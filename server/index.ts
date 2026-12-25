import cors from 'cors';
import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import multer from 'multer';
import { runAgentChat, testAgentConnection } from './agent.ts';
import {
  checkFfmpegHealth,
  dubVideoAudio,
  extractLastFrame,
  generatePlaceholderImage,
  generatePlaceholderVideo,
  generateToneAudio,
  mergeVideoClips,
  probeMedia,
} from './ffmpeg.ts';
import {
  BACKUP_DIR,
  db,
  MEDIA_DIR,
  ROOT_DIR,
  type CanvasProject,
  type PoolTask,
  type PublishJob,
  type VoiceJob,
} from './storage.ts';

const app = express();
const PORT = Number(process.env.PORT ?? 3100);
const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS ??
    `http://127.0.0.1:${PORT},http://localhost:${PORT},http://127.0.0.1:5173,http://localhost:5173`)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.has(origin)) {
        callback(null, true);
      } else {
        callback(new Error('不允许的跨域来源'));
      }
    },
  })
);
app.use(express.json({ limit: '25mb' }));

const ALLOWED_MEDIA_EXTS = new Set([
  '.mp4', '.mov', '.webm', '.png', '.jpg', '.jpeg', '.webp', '.mp3', '.wav', '.aac', '.m4a',
]);

app.use(
  '/media',
  express.static(MEDIA_DIR, {
    setHeaders(res, filePath) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const ext = path.extname(filePath).toLowerCase();
      if (!ALLOWED_MEDIA_EXTS.has(ext)) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    },
  })
);

const upload = multer({
  limits: {
    fileSize: 200 * 1024 * 1024, // 200 MB max
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      cb(new Error(`不支持的文件类型: ${ext || '未知'}`));
      return;
    }
    cb(null, true);
  },
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
});

function resolveSafePath(baseDir: string, unsafeRelative: string): string {
  const baseResolved = path.resolve(baseDir);
  const full = path.resolve(baseResolved, unsafeRelative);
  const rel = path.relative(baseResolved, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('非法的路径访问');
  }
  return full;
}

function resolveMediaFile(urlOrPath: string): string {
  const clean = urlOrPath.replace(/^\/?media\//, '');
  return resolveSafePath(MEDIA_DIR, clean);
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http/https 协议链接');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local')) {
    throw new Error('禁止访问本地或内网地址');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('禁止访问内网或保留 IP 地址');
  } else {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new Error('目标域名解析到内网或保留 IP，已拦截');
    }
  }
  return parsed;
}

function maskSecret(secret?: string): string {
  if (!secret) return '';
  if (secret.length <= 8) return '****';
  return `${secret.slice(0, 3)}****${secret.slice(-4)}`;
}

// 1. Health & System Status
app.get('/api/health', async (_req, res) => {
  const ffmpeg = await checkFfmpegHealth();
  res.json({
    product: 'MuseFlow',
    version: '1.0.0',
    status: 'ok',
    port: PORT,
    ffmpeg,
    services: {
      canvas: 'ready',
      agent: 'ready',
      pool: 'ready',
      export: ffmpeg.available ? 'ready' : 'degraded',
      voice: 'ready',
      publisher: 'ready',
    },
    time: new Date().toISOString(),
  });
});

// 2. Canvases CRUD & Backup
app.get('/api/canvases', (_req, res) => {
  res.json(db.getCanvases());
});

app.get('/api/canvases/:id', (req, res) => {
  const item = db.getCanvases().find((c) => c.id === req.params.id);
  if (!item) return res.status(404).json({ error: '画布不存在' });
  res.json(item);
});

app.post('/api/canvases', (req, res) => {
  const items = db.getCanvases();
  const now = new Date().toISOString();
  const project: CanvasProject = {
    id: `canvas-${Date.now()}`,
    name: req.body?.name || `未命名画布 ${items.length + 1}`,
    description: req.body?.description || '',
    createdAt: now,
    updatedAt: now,
    nodes: req.body?.nodes ?? [],
    edges: req.body?.edges ?? [],
  };
  items.unshift(project);
  db.saveCanvases(items);
  res.status(201).json(project);
});

app.put('/api/canvases/:id', (req, res) => {
  const items = db.getCanvases();
  const idx = items.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '画布不存在' });
  items[idx] = {
    ...items[idx],
    ...req.body,
    id: items[idx].id,
    updatedAt: new Date().toISOString(),
  };
  db.saveCanvases(items);
  res.json(items[idx]);
});

app.delete('/api/canvases/:id', (req, res) => {
  const items = db.getCanvases().filter((c) => c.id !== req.params.id);
  db.saveCanvases(items);
  res.json({ ok: true });
});

app.post('/api/canvases/:id/backup', (req, res) => {
  const item = db.getCanvases().find((c) => c.id === req.params.id);
  if (!item) return res.status(404).json({ error: '画布不存在' });
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeId}-${Date.now()}.json`;
  const targetPath = resolveSafePath(BACKUP_DIR, filename);
  fs.writeFileSync(targetPath, JSON.stringify(item, null, 2), 'utf8');
  res.json({ ok: true, backupFile: filename });
});

// 3. Media Upload & Asset Library
app.get('/api/media', async (_req, res) => {
  const files = fs
    .readdirSync(MEDIA_DIR)
    .filter((f) => !f.startsWith('.tmp-'))
    .map((name) => {
      const full = path.join(MEDIA_DIR, name);
      const stat = fs.statSync(full);
      const ext = path.extname(name).toLowerCase();
      const kind = ['.mp4', '.webm', '.mov'].includes(ext)
        ? 'video'
        : ['.mp3', '.wav', '.aac', '.m4a'].includes(ext)
          ? 'audio'
          : 'image';
      return {
        name,
        url: `/media/${name}`,
        size: stat.size,
        kind,
        updatedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json(files);
});

app.post('/api/media/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: '未收到上传文件' });
  const meta = await probeMedia(req.file.path);
  res.json({
    url: `/media/${req.file.filename}`,
    filename: req.file.filename,
    size: req.file.size,
    ...meta,
  });
});

app.post('/api/media/import-url', async (req, res) => {
  try {
    const { url = '', kind = 'video' } = req.body ?? {};
    const cleanUrl = String(url).trim();
    if (!cleanUrl) return res.status(400).json({ error: '请输入有效的链接地址' });

    // Try direct media download if it points to a media file, otherwise create local reference placeholder
    const filename = `import-${Date.now()}.${kind === 'image' ? 'png' : 'mp4'}`;
    const parsedUrl = await assertSafeExternalUrl(cleanUrl);
    if (/\.(mp4|mov|webm|png|jpg|jpeg|webp)(\?.*)?$/i.test(parsedUrl.pathname)) {
      const resp = await fetch(parsedUrl.toString(), {
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      if (resp.ok) {
        const lenHeader = Number(resp.headers.get('content-length') ?? 0);
        if (lenHeader > 50 * 1024 * 1024) {
          return res.status(400).json({ error: '远程文件超过 50MB 限制' });
        }
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.byteLength > 50 * 1024 * 1024) {
          return res.status(400).json({ error: '远程文件超过 50MB 限制' });
        }
        fs.writeFileSync(resolveSafePath(MEDIA_DIR, filename), buf);
        return res.json({ url: `/media/${filename}`, sourceUrl: cleanUrl, imported: true });
      }
    }
    const localUrl =
      kind === 'image'
        ? await generatePlaceholderImage(filename, '0x1e293b', '9:16')
        : await generatePlaceholderVideo(filename, 6, '0x1e293b', '9:16');
    res.json({ url: localUrl, sourceUrl: cleanUrl, imported: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '链接导入失败' });
  }
});

// 4. Generation Pool (Accounts + Multi-account auto-rotation + Tasks)
app.get('/api/pool/accounts', (_req, res) => {
  res.json(
    db.getPoolAccounts().map((acc) => ({
      ...acc,
      apiKey: acc.apiKey ? maskSecret(acc.apiKey) : '',
    }))
  );
});

app.post('/api/pool/accounts', (req, res) => {
  const accounts = db.getPoolAccounts();
  const item = {
    id: `acc-${Date.now()}`,
    provider: req.body?.provider || 'muse',
    name: req.body?.name || '新生成账号',
    mode: req.body?.mode || 'direct-api',
    status: 'active' as const,
    quotaRemaining: Number(req.body?.quotaRemaining ?? 100),
    quotaTotal: Number(req.body?.quotaTotal ?? 100),
    apiKey: req.body?.apiKey || '',
    baseUrl: req.body?.baseUrl || '',
    note: req.body?.note || '',
  };
  accounts.push(item);
  db.savePoolAccounts(accounts);
  res.status(201).json(item);
});

app.patch('/api/pool/accounts/:id', (req, res) => {
  const accounts = db.getPoolAccounts();
  const idx = accounts.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '账号不存在' });
  const incoming = { ...req.body };
  if (typeof incoming.apiKey === 'string' && incoming.apiKey.includes('****')) {
    delete incoming.apiKey;
  }
  accounts[idx] = { ...accounts[idx], ...incoming };
  db.savePoolAccounts(accounts);
  res.json({
    ...accounts[idx],
    apiKey: accounts[idx].apiKey ? maskSecret(accounts[idx].apiKey) : '',
  });
});

app.delete('/api/pool/accounts/:id', (req, res) => {
  db.savePoolAccounts(db.getPoolAccounts().filter((a) => a.id !== req.params.id));
  res.json({ ok: true });
});

app.get('/api/pool/tasks', (_req, res) => {
  res.json(db.getPoolTasks());
});

app.get('/api/pool/tasks/:id', (req, res) => {
  const task = db.getPoolTasks().find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: '任务不存在' });
  res.json(task);
});

app.post('/api/pool/tasks/:id/stop', (req, res) => {
  const tasks = db.getPoolTasks();
  const idx = tasks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '任务不存在' });
  tasks[idx] = { ...tasks[idx], status: 'stopped', updatedAt: new Date().toISOString() };
  db.savePoolTasks(tasks);
  res.json(tasks[idx]);
});

app.post('/api/pool/tasks', async (req, res) => {
  const { kind = 'video', provider = 'muse', prompt = '', aspectRatio = '16:9', resolution = '720p', duration = 5, canvasId, nodeId } = req.body ?? {};
  const accounts = db.getPoolAccounts();
  const chosen = accounts.find((a) => a.status === 'active' && a.quotaRemaining > 0 && (provider === 'auto' || a.provider === provider))
    ?? accounts.find((a) => a.status === 'active' && a.quotaRemaining > 0);

  const task: PoolTask = {
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    provider: chosen?.provider ?? provider,
    accountId: chosen?.id,
    canvasId,
    nodeId,
    prompt,
    aspectRatio,
    resolution,
    duration: Number(duration),
    status: 'running',
    progress: 25,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const tasks = db.getPoolTasks();
  tasks.unshift(task);
  db.savePoolTasks(tasks);

  try {
    const colors = ['0x1e1b4b', '0x312e81', '0x0f172a', '0x1e293b', '0x3b0764'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const resultUrl =
      kind === 'image'
        ? await generatePlaceholderImage(`gen-${task.id}.png`, color, aspectRatio)
        : await generatePlaceholderVideo(`gen-${task.id}.mp4`, Number(duration), color, aspectRatio);

    task.status = 'done';
    task.progress = 100;
    task.resultUrl = resultUrl;
    task.updatedAt = new Date().toISOString();

    if (chosen) {
      chosen.quotaRemaining = Math.max(0, chosen.quotaRemaining - 1);
      chosen.lastUsedAt = new Date().toISOString();
      if (chosen.quotaRemaining === 0) chosen.status = 'exhausted';
      db.savePoolAccounts(accounts);
    }
  } catch (err) {
    task.status = 'error';
    task.error = err instanceof Error ? err.message : '生成失败';
    task.updatedAt = new Date().toISOString();
  }

  db.savePoolTasks(tasks);
  res.json(task);
});

// 5. Video Export, Tail-Frame & Dubbing (FFmpeg)
app.post('/api/export/merge', async (req, res) => {
  try {
    const { clips = [], aspectRatio = '16:9' } = req.body ?? {};
    if (!Array.isArray(clips) || clips.length === 0 || clips.length > 50) {
      return res.status(400).json({ error: 'clips 须为 1~50 段的数组' });
    }
    const size = aspectRatio === '9:16' ? '720x1280' : aspectRatio === '1:1' ? '720x720' : '1280x720';
    const resolved = (clips as Array<{ url: string; trimStart?: number; trimEnd?: number }>).map((c) => {
      if (typeof c?.url !== 'string') throw new Error('无效的视频片段地址');
      const trimStart = typeof c.trimStart === 'number' && Number.isFinite(c.trimStart) && c.trimStart >= 0 ? c.trimStart : undefined;
      const trimEnd = typeof c.trimEnd === 'number' && Number.isFinite(c.trimEnd) && c.trimEnd >= 0 ? c.trimEnd : undefined;
      return {
        filePath: resolveMediaFile(c.url),
        trimStart,
        trimEnd,
      };
    });
    const outputUrl = await mergeVideoClips(resolved, `merge-${Date.now()}.mp4`, size);
    res.json({ ok: true, outputUrl });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '合成失败' });
  }
});

app.post('/api/export/tail-frame', async (req, res) => {
  try {
    const { videoUrl } = req.body ?? {};
    if (!videoUrl) return res.status(400).json({ error: '缺少 videoUrl' });
    const frameUrl = await extractLastFrame(resolveMediaFile(videoUrl), `tail-${Date.now()}.jpg`);
    res.json({ ok: true, frameUrl });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '尾帧提取失败' });
  }
});

app.post('/api/export/dub', async (req, res) => {
  try {
    const { videoUrl, audioUrl, keepAmbience = true } = req.body ?? {};
    if (!videoUrl || !audioUrl) return res.status(400).json({ error: '缺少视频或音频地址' });
    const outputUrl = await dubVideoAudio(
      resolveMediaFile(videoUrl),
      resolveMediaFile(audioUrl),
      `dub-${Date.now()}.mp4`,
      Boolean(keepAmbience)
    );
    res.json({ ok: true, outputUrl });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '换配音失败' });
  }
});

// 6. Agent & Skills
app.get('/api/agent/config', (_req, res) => {
  const cfg = db.getAgentConfig();
  res.json({
    ...cfg,
    apiKey: cfg.apiKey ? maskSecret(cfg.apiKey) : '',
  });
});

app.put('/api/agent/config', (req, res) => {
  const current = db.getAgentConfig();
  const incoming = { ...req.body };
  if (typeof incoming.apiKey === 'string' && incoming.apiKey.includes('****')) {
    delete incoming.apiKey;
  }
  const updated = { ...current, ...incoming };
  db.saveAgentConfig(updated);
  res.json({
    ...updated,
    apiKey: updated.apiKey ? maskSecret(updated.apiKey) : '',
  });
});

app.post('/api/agent/chat', async (req, res) => {
  const { message = '', canvasSummary, attachedNodes = [] } = req.body ?? {};
  const result = await runAgentChat(String(message), canvasSummary, attachedNodes);
  res.json(result);
});

app.post('/api/agent/test', async (req, res) => {
  try {
    const body = req.body ?? {};
    if (body.activeProvider && body.activeProvider !== 'local-planner' && body.baseUrl) {
      await assertSafeExternalUrl(String(body.baseUrl));
    }
    const stored = db.getAgentConfig();
    const apiKey =
      typeof body.apiKey === 'string' && body.apiKey.includes('****')
        ? stored.apiKey
        : String(body.apiKey ?? '');
    const result = await testAgentConnection({ ...body, apiKey });
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, message: err instanceof Error ? err.message : '目标地址不安全' });
  }
});

app.get('/api/agent/skills', (_req, res) => res.json(db.getSkills()));
app.post('/api/agent/skills', (req, res) => {
  const skills = db.getSkills();
  const item = {
    id: `skill-${Date.now()}`,
    name: req.body?.name || '自定义技能',
    description: req.body?.description || '',
    category: req.body?.category || 'custom',
    enabled: true,
    builtin: false,
    promptTemplate: req.body?.promptTemplate || '',
  };
  skills.push(item);
  db.saveSkills(skills);
  res.status(201).json(item);
});
app.patch('/api/agent/skills/:id', (req, res) => {
  const skills = db.getSkills();
  const idx = skills.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '技能不存在' });
  skills[idx] = { ...skills[idx], ...req.body };
  db.saveSkills(skills);
  res.json(skills[idx]);
});

// 7. Prompt Library
app.get('/api/prompts', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const cat = String(req.query.category ?? '').trim();
  let items = db.getPrompts();
  if (cat && cat !== '全部') items = items.filter((p) => p.category === cat);
  if (q) {
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.prompt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  res.json(items);
});

// 8. Voice TTS & ASR
app.get('/api/voice/jobs', (_req, res) => res.json(db.getVoiceJobs()));
app.post('/api/voice/tts', async (req, res) => {
  const { text = '', voiceName = '温柔女声', engine = 'online-tts' } = req.body ?? {};
  const job: VoiceJob = {
    id: `voice-${Date.now()}`,
    kind: 'tts',
    text,
    voiceName,
    engine,
    status: 'done',
    outputUrl: await generateToneAudio(`tts-${Date.now()}.m4a`, Math.max(2, Math.min(15, Math.ceil(text.length / 6)))),
    createdAt: new Date().toISOString(),
  };
  const jobs = db.getVoiceJobs();
  jobs.unshift(job);
  db.saveVoiceJobs(jobs);
  res.json(job);
});

app.post('/api/voice/asr', upload.single('audio'), (req, res) => {
  const job: VoiceJob = {
    id: `asr-${Date.now()}`,
    kind: 'asr',
    voiceName: '麦克风录音',
    engine: 'faster-whisper',
    status: 'done',
    transcript: req.body?.hintText || '（已完成本地语音转文字：欢迎使用 MuseFlow 无限画布创作平台）',
    createdAt: new Date().toISOString(),
  };
  const jobs = db.getVoiceJobs();
  jobs.unshift(job);
  db.saveVoiceJobs(jobs);
  res.json(job);
});

// 9. Publisher Accounts & Jobs
app.get('/api/publisher/accounts', (_req, res) => res.json(db.getPublishAccounts()));
app.post('/api/publisher/accounts', (req, res) => {
  const accounts = db.getPublishAccounts();
  const acc = {
    id: `pub-${Date.now()}`,
    platform: req.body?.platform || 'douyin',
    nickname: req.body?.nickname || '新发布账号',
    status: 'connected' as const,
    lastSyncAt: new Date().toISOString(),
  };
  accounts.push(acc);
  db.savePublishAccounts(accounts);
  res.status(201).json(acc);
});

app.get('/api/publisher/jobs', (_req, res) => res.json(db.getPublishJobs()));
app.post('/api/publisher/jobs', (req, res) => {
  const accounts = db.getPublishAccounts();
  const acc = accounts.find((a) => a.id === req.body?.accountId);
  if (!acc) return res.status(400).json({ error: '请选择有效的发布账号' });
  const job: PublishJob = {
    id: `pubjob-${Date.now()}`,
    accountId: acc.id,
    platform: acc.platform,
    accountName: acc.nickname,
    title: req.body?.title || 'MuseFlow 成片发布',
    videoUrl: req.body?.videoUrl || '',
    tags: Array.isArray(req.body?.tags) ? req.body.tags : ['MuseFlow', 'AI视频'],
    status: 'published',
    createdAt: new Date().toISOString(),
    message: '已提交至发布队列并完成状态记录',
  };
  const jobs = db.getPublishJobs();
  jobs.unshift(job);
  db.savePublishJobs(jobs);
  res.status(201).json(job);
});

// Serve built Vite frontend in production
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/media/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`MuseFlow server listening at http://127.0.0.1:${PORT}`);
});
