import {
  Activity,
  Bot,
  CheckCircle2,
  Copy,
  Cpu,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Mic,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { useMuseStore } from '../store/useMuseStore';
import type {
  AgentConfig,
  HealthInfo,
  MediaAsset,
  PoolAccount,
  PoolTask,
  PromptTemplate,
  PublishAccount,
  PublishJob,
  SkillItem,
  VoiceJob,
} from '../types';

export function WorkbenchView() {
  const { canvases, openCanvas, createAndOpenCanvas, deleteCanvas, setActiveTab } = useMuseStore();
  const [newName, setNewName] = useState('');
  const [media, setMedia] = useState<MediaAsset[]>([]);

  useEffect(() => {
    api.getMedia().then(setMedia).catch(() => {});
  }, []);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-8">
      {/* Hero */}
      <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/60 via-zinc-900 to-zinc-950 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              MuseFlow · 一个人 + AI，就是一支内容团队
            </div>
            <h1 className="mt-3 text-2xl font-bold text-zinc-100">
              说一句话，从剧本、出图、出视频到配音、合成、全平台发布，全自动完成
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              支持多账号生成池自动轮询、FFmpeg 选段合成与尾帧续接、许愿池 Agent 一句话全自动编排。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="输入新画布名称..."
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={() => {
                createAndOpenCanvas(newName.trim() || `MuseFlow 项目 ${canvases.length + 1}`);
                setNewName('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              新建画布
            </button>
          </div>
        </div>

        {/* Quick Entry Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: '生成流量池', desc: 'Muse / API 多号轮询', tab: 'pool' as const, icon: Cpu },
            { label: '提示词库', desc: '精选商业/影视提示词', tab: 'prompts' as const, icon: Wand2 },
            { label: '配音与转写', desc: '配音合成与 Whisper 转写', tab: 'voice' as const, icon: Mic },
            { label: '发布中心', desc: '抖音/小红书/TikTok 队列', tab: 'publisher' as const, icon: Share2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                className="flex items-start gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-left hover:border-violet-500/40 hover:bg-zinc-900"
              >
                <Icon className="mt-0.5 h-5 w-5 text-violet-400" />
                <div>
                  <div className="text-sm font-semibold text-zinc-100">{item.label}</div>
                  <div className="text-xs text-zinc-400">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Canvases List */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
          <FolderOpen className="h-4 w-4 text-violet-400" />
          我的无限画布 ({canvases.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {canvases.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 hover:border-violet-500/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-zinc-100">{c.name}</h3>
                  <button
                    type="button"
                    onClick={() => deleteCanvas(c.id)}
                    className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                    title="删除画布"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                  {c.description || '无限画布创作项目'}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-3">
                <span className="text-[11px] text-zinc-500">
                  {c.nodes.length} 节点 · 更新于 {new Date(c.updatedAt).toLocaleDateString()}
                </span>
                <button
                  type="button"
                  onClick={() => openCanvas(c.id)}
                  className="rounded-lg bg-violet-600/20 px-3 py-1 text-xs font-medium text-violet-300 hover:bg-violet-600 hover:text-white"
                >
                  打开画布
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Local Media Assets */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
          <Film className="h-4 w-4 text-emerald-400" />
          本地素材库 ({media.length})
        </h2>
        {media.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
            暂无生成或上传的本地素材。在画布中生成视频/图片或上传素材后会自动收录于此。
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {media.slice(0, 12).map((m) => (
              <div key={m.name} className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 text-xs">
                {m.kind === 'image' && (
                  <img src={m.url} alt={m.name} className="h-28 w-full rounded-lg object-cover" />
                )}
                {m.kind === 'video' && (
                  <video src={m.url} controls className="h-28 w-full rounded-lg bg-black object-contain" />
                )}
                {m.kind === 'audio' && <audio src={m.url} controls className="my-6 w-full" />}
                <div className="mt-2 truncate font-medium text-zinc-300">{m.name}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ImageStudioView() {
  const { addNode, setActiveTab, showToast } = useMuseStore();
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('3:4');
  const [count, setCount] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [results, setResults] = useState<string[]>([]);

  const handleGenerate = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    try {
      const urls: string[] = [];
      for (let i = 0; i < count; i++) {
        const task = await api.createPoolTask({
          kind: 'image',
          provider: 'auto',
          prompt,
          aspectRatio,
        });
        if (task.resultUrl) urls.push(task.resultUrl);
      }
      setResults((prev) => [...urls, ...prev]);
      showToast(`已生成 ${urls.length} 张图片`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '生图失败');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-100">生图工作台</h1>
        <p className="text-xs text-zinc-400">快速批量生成商品图、人物三视图、场景图与参考图，一键发送到无限画布。</p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="输入画面描述（支持中英文提示词）..."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-100 outline-none focus:border-violet-500"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-200"
            >
              <option value="3:4">3:4 竖版</option>
              <option value="9:16">9:16 全屏竖版</option>
              <option value="16:9">16:9 横版</option>
              <option value="1:1">1:1 方形</option>
            </select>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-200"
            >
              <option value={1}>1 张</option>
              <option value={2}>2 张</option>
              <option value={4}>4 张</option>
            </select>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
            {generating ? '生成中...' : '立即生图'}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {results.map((url, idx) => (
          <div key={idx} className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 space-y-2">
            <img src={url} alt={`gen-${idx}`} className="h-44 w-full rounded-lg object-cover" />
            <button
              type="button"
              onClick={() => {
                addNode('image', { label: `工作台图片 #${idx + 1}`, mediaUrl: url, prompt, status: 'done' });
                setActiveTab('canvas');
                showToast('已添加到画布');
              }}
              className="w-full rounded-lg bg-violet-600/20 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-600 hover:text-white"
            >
              发送到画布
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PoolView() {
  const { showToast } = useMuseStore();
  const [accounts, setAccounts] = useState<PoolAccount[]>([]);
  const [tasks, setTasks] = useState<PoolTask[]>([]);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<'muse' | 'openai' | 'custom'>('muse');
  const [mode, setMode] = useState<'direct-api' | 'browser'>('direct-api');

  const refresh = () => {
    api.getPoolAccounts().then(setAccounts).catch(() => {});
    api.getPoolTasks().then(setTasks).catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleAdd = async () => {
    if (!name.trim()) return;
    await api.createPoolAccount({ name, provider, mode, quotaRemaining: 100, quotaTotal: 100 });
    setName('');
    refresh();
    showToast('已添加生成池账号');
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">生成流量池 · 多账号自动轮询</h1>
          <p className="text-xs text-zinc-400">
            统一管理 Muse、OpenAI 等生成账号，额度耗尽自动切换下一账号。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as typeof provider)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
          >
            <option value="muse">Muse</option>
            <option value="openai">OpenAI / Sora</option>
            <option value="custom">自定义接口</option>
          </select>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
          >
            <option value="direct-api">新接口（直连）</option>
            <option value="browser">老接口（浏览器）</option>
          </select>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="账号备注名称..."
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" />
            添加账号
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((acc) => (
          <div key={acc.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">{acc.name}</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                {acc.provider} · {acc.mode === 'direct-api' ? '直连' : '浏览器'}
              </span>
            </div>
            <div className="text-xs text-zinc-400">
              剩余额度：{acc.quotaRemaining} / {acc.quotaTotal}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-violet-500"
                style={{ width: `${Math.min(100, (acc.quotaRemaining / Math.max(1, acc.quotaTotal)) * 100)}%` }}
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={async () => {
                  await api.deletePoolAccount(acc.id);
                  refresh();
                }}
                className="text-xs text-zinc-500 hover:text-rose-400"
              >
                移除
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-200">最近生成任务 ({tasks.length})</h2>
        <div className="space-y-2">
          {tasks.slice(0, 15).map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs"
            >
              <div className="truncate pr-4">
                <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                  {t.kind}
                </span>
                <span className="text-zinc-200">{t.prompt || '(无提示词)'}</span>
              </div>
              <span className={t.status === 'done' ? 'text-emerald-400' : 'text-amber-400'}>
                {t.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PromptsView() {
  const { addNode, setActiveTab, showToast } = useMuseStore();
  const [prompts, setPrompts] = useState<PromptTemplate[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('全部');

  useEffect(() => {
    api.getPrompts(q, category).then(setPrompts).catch(() => {});
  }, [q, category]);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">提示词库</h1>
          <p className="text-xs text-zinc-400">浏览影视、商业广告、东方美学提示词模板，一键插入画布。</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索提示词或标签..."
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-violet-500"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
          >
            {['全部', '商业广告', '科幻视觉', '自然风景', '东方美学', '人物口播'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {prompts.map((p) => (
          <div key={p.id} className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900 p-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-zinc-100">{p.title}</h3>
                <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-300">
                  {p.category}
                </span>
              </div>
              <p className="mt-2 rounded-lg bg-zinc-950 p-2.5 text-xs leading-relaxed text-zinc-300">
                {p.prompt}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(p.prompt);
                  showToast('已复制提示词');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                <Copy className="h-3 w-3" />
                复制
              </button>
              <button
                type="button"
                onClick={() => {
                  addNode('prompt', { label: p.title, prompt: p.prompt });
                  setActiveTab('canvas');
                  showToast(`已插入「${p.title}」到画布`);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-500"
              >
                <Plus className="h-3 w-3" />
                插入画布
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VoiceView() {
  const { showToast } = useMuseStore();
  const [jobs, setJobs] = useState<VoiceJob[]>([]);
  const [text, setText] = useState('欢迎使用 MuseFlow 无限画布，让视频创作更高效。');
  const [voiceName, setVoiceName] = useState('温柔女声');
  const [engine, setEngine] = useState('online-tts');
  const [asrResult, setAsrResult] = useState('');

  useEffect(() => {
    api.getVoiceJobs().then(setJobs).catch(() => {});
  }, []);

  const handleTts = async () => {
    if (!text.trim()) return;
    const job = await api.createTtsJob({ text, voiceName, engine });
    setJobs((prev) => [job, ...prev]);
    showToast('配音任务已完成');
  };

  const handleAsrUpload = async (file?: File) => {
    const job = await api.createAsrJob(file);
    setAsrResult(job.transcript ?? '');
    setJobs((prev) => [job, ...prev]);
    showToast('语音转文字已完成');
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-100">配音与语音转文字</h1>
        <p className="text-xs text-zinc-400">
          支持在线配音、本机千问声音复刻队列、语音转文字（Whisper/SenseVoice）及视频换配音。
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* TTS */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Volume2 className="h-4 w-4 text-pink-400" />
            AI 配音合成
          </h2>
          <div className="flex gap-2">
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
            >
              <option value="online-tts">在线配音</option>
              <option value="local-qwen">本机千问声音复刻</option>
            </select>
            <select
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200"
            >
              <option value="温柔女声">温柔女声</option>
              <option value="磁性男声">磁性男声</option>
              <option value="新闻播报">新闻播报</option>
              <option value="自定义复刻音色">自定义复刻音色</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200 outline-none focus:border-violet-500"
          />
          <button
            type="button"
            onClick={handleTts}
            className="inline-flex items-center gap-1.5 rounded-lg bg-pink-600 px-4 py-2 text-xs font-medium text-white hover:bg-pink-500"
          >
            <Mic className="h-3.5 w-3.5" />
            生成配音
          </button>
        </div>

        {/* ASR */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Mic className="h-4 w-4 text-sky-400" />
            本地语音转文字 (Whisper / SenseVoice)
          </h2>
          <p className="text-xs text-zinc-400">上传音频/视频文件或直接触发测试转写，自动输出台词文本。</p>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-700">
              <Upload className="h-3.5 w-3.5" />
              上传音频转写
              <input
                type="file"
                accept="audio/*,video/*"
                className="hidden"
                onChange={(e) => handleAsrUpload(e.target.files?.[0])}
              />
            </label>
            <button
              type="button"
              onClick={() => handleAsrUpload()}
              className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500"
            >
              快速测试转写
            </button>
          </div>
          <textarea
            rows={4}
            readOnly
            value={asrResult}
            placeholder="转写结果将显示在这里..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-200"
          />
        </div>
      </div>

      {/* History */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-200">配音与转写记录 ({jobs.length})</h2>
        {jobs.slice(0, 10).map((j) => (
          <div key={j.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs">
            <div className="truncate pr-4 text-zinc-200">
              <span className="mr-2 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px]">{j.kind.toUpperCase()}</span>
              {j.text || j.transcript}
            </div>
            {j.outputUrl && <audio src={j.outputUrl} controls className="h-8" />}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PublisherView() {
  const { showToast } = useMuseStore();
  const [accounts, setAccounts] = useState<PublishAccount[]>([]);
  const [jobs, setJobs] = useState<PublishJob[]>([]);
  const [selectedAcc, setSelectedAcc] = useState('');
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');

  useEffect(() => {
    api.getPublishAccounts().then((accs) => {
      setAccounts(accs);
      if (accs[0]) setSelectedAcc(accs[0].id);
    });
    api.getPublishJobs().then(setJobs);
  }, []);

  const handlePublish = async () => {
    if (!selectedAcc || !title.trim()) return;
    const job = await api.createPublishJob({
      accountId: selectedAcc,
      title,
      videoUrl: videoUrl || '/media/demo.mp4',
      tags: ['MuseFlow', 'AI创作'],
    });
    setJobs((prev) => [job, ...prev]);
    setTitle('');
    showToast('已提交至发布队列');
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-zinc-100">发布中心 · 多平台成片分发</h1>
        <p className="text-xs text-zinc-400">管理抖音、小红书、TikTok、B站账号，支持同条视频再次发布与状态核对。</p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-zinc-100">新建发布任务</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={selectedAcc}
            onChange={(e) => setSelectedAcc(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                [{a.platform}] {a.nickname}
              </option>
            ))}
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="视频标题..."
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
          />
          <input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="成片地址 (如 /media/merge-xxx.mp4)"
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
          />
        </div>
        <button
          type="button"
          onClick={handlePublish}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
        >
          <Send className="h-3.5 w-3.5" />
          立即发布
        </button>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-200">发布记录 ({jobs.length})</h2>
        {jobs.map((j) => (
          <div key={j.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs">
            <div>
              <span className="mr-2 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] text-violet-300">
                {j.platform}
              </span>
              <span className="font-medium text-zinc-100">{j.title}</span>
              <span className="ml-2 text-zinc-500">({j.accountName})</span>
            </div>
            <span className="text-emerald-400">{j.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsView() {
  const { showToast, theme, toggleTheme } = useMuseStore();
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [cfg, setCfg] = useState<AgentConfig | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
    api.getAgentConfig().then(setCfg).catch(() => {});
    api.getSkills().then(setSkills).catch(() => {});
  }, []);

  const applyPreset = (preset: NonNullable<AgentConfig['preset']>) => {
    if (!cfg) return;
    const map: Record<string, { activeProvider: AgentConfig['activeProvider']; baseUrl: string; model: string }> = {
      'local-planner': { activeProvider: 'local-planner', baseUrl: '', model: 'local-planner' },
      deepseek: { activeProvider: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
      glm: { activeProvider: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
      agnes: { activeProvider: 'openai', baseUrl: 'https://api.agnes.ai/v1', model: 'agnes-2.5-flash' },
      anthropic: { activeProvider: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-3-5-sonnet-latest' },
      openai: { activeProvider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      codex: { activeProvider: 'codex', baseUrl: 'https://api.openai.com/v1', model: 'codex-mini' },
    };
    const chosen = map[preset];
    if (chosen) setCfg({ ...cfg, preset, ...chosen });
  };

  const handleTest = async () => {
    if (!cfg) return;
    const res = await api.testAgentConnection(cfg);
    setTestMsg(res.message);
    showToast(res.message);
  };

  const saveCfg = async () => {
    if (!cfg) return;
    await api.updateAgentConfig(cfg);
    showToast('Agent 模型配置已保存');
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">系统状态、模型配置与技能库</h1>
          <p className="text-xs text-zinc-400">查看 MuseFlow 服务健康状态，配置 OpenAI / Anthropic / Codex 模型与内置技能开关。</p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
        >
          切换主题：{theme === 'dark' ? '深色' : '浅色'}
        </button>
      </div>

      {health && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-zinc-100">
            <Activity className="h-4 w-4 text-emerald-400" />
            MuseFlow 服务状态 (v{health.version} · Port {health.port})
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {Object.entries(health.services).map(([k, v]) => (
              <span key={k} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                {k}: {v}
              </span>
            ))}
          </div>
          <div className="text-zinc-400">
            FFmpeg：{health.ffmpeg.available ? `可用 (${health.ffmpeg.ffmpegPath})` : '未检测到'}
          </div>
        </div>
      )}

      {cfg && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 space-y-3 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Bot className="h-4 w-4 text-violet-400" />
            许愿池 Agent 模型配置
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'local-planner' as const, label: '本地编排' },
              { id: 'deepseek' as const, label: 'DeepSeek' },
              { id: 'glm' as const, label: '智谱 GLM' },
              { id: 'agnes' as const, label: 'Agnes 国际版' },
              { id: 'anthropic' as const, label: 'Anthropic 官方' },
              { id: 'openai' as const, label: 'OpenAI' },
              { id: 'codex' as const, label: 'Codex' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                  cfg.preset === p.id
                    ? 'border-violet-500 bg-violet-600/20 text-violet-200'
                    : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={cfg.activeProvider}
              onChange={(e) => setCfg({ ...cfg, activeProvider: e.target.value as AgentConfig['activeProvider'] })}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200"
            >
              <option value="local-planner">本地智能编排（无需 Key）</option>
              <option value="openai">OpenAI 兼容格式</option>
              <option value="anthropic">Anthropic / Claude 格式</option>
              <option value="codex">Codex 运行时</option>
            </select>
            <input
              value={cfg.model}
              onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
              placeholder="模型 ID (如 deepseek-chat / claude-3-5-sonnet-latest)"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200"
            />
            <input
              value={cfg.baseUrl}
              onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
              placeholder="API Base URL"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200"
            />
            <input
              type="password"
              value={cfg.apiKey}
              onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
              placeholder="API Key (留空则使用本地编排)"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-200"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={saveCfg}
              className="rounded-lg bg-violet-600 px-4 py-2 font-medium text-white hover:bg-violet-500"
            >
              保存配置
            </button>
            <button
              type="button"
              onClick={handleTest}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 font-medium text-zinc-200 hover:bg-zinc-800"
            >
              测试连接
            </button>
            {testMsg && <span className="text-zinc-300">{testMsg}</span>}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-zinc-200">技能库 ({skills.length})</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {skills.map((s) => (
            <div key={s.id} className="flex items-start justify-between rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-xs">
              <div>
                <div className="font-semibold text-zinc-100">{s.name}</div>
                <div className="mt-1 text-zinc-400">{s.description}</div>
              </div>
              <input
                type="checkbox"
                checked={s.enabled}
                onChange={async (e) => {
                  const updated = await api.toggleSkill(s.id, e.target.checked);
                  setSkills((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                }}
                className="mt-1 h-4 w-4 accent-violet-600"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
