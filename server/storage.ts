import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.MUSEFLOW_DATA_DIR
  ? path.resolve(process.env.MUSEFLOW_DATA_DIR)
  : path.join(ROOT_DIR, 'data');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');

for (const dir of [DATA_DIR, MEDIA_DIR, BACKUP_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export interface CanvasNodeData {
  label: string;
  nodeType: 'script' | 'prompt' | 'storyboard' | 'image' | 'video' | 'audio' | 'config' | 'group' | 'merge';
  content?: string;
  prompt?: string;
  negativePrompt?: string;
  model?: string;
  aspectRatio?: string;
  duration?: number;
  mediaUrl?: string;
  thumbnailUrl?: string;
  status?: 'idle' | 'queued' | 'running' | 'done' | 'error';
  progress?: number;
  error?: string;
  trimStart?: number;
  trimEnd?: number;
  voiceId?: string;
  speed?: number;
  keepAmbience?: boolean;
  resolution?: '480p' | '720p' | '1080p';
  customWidth?: number;
  customHeight?: number;
  generationMode?: 'first-last-frame' | 'omni-reference';
  imageCount?: number;
  taskId?: string;
  metadata?: Record<string, unknown>;
}

export interface CanvasProject {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: CanvasNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
    animated?: boolean;
  }>;
}

export interface PoolAccount {
  id: string;
  provider: 'muse' | 'openai' | 'anthropic' | 'custom';
  name: string;
  mode: 'browser' | 'direct-api';
  status: 'active' | 'exhausted' | 'disabled' | 'needs-login';
  quotaRemaining: number;
  quotaTotal: number;
  apiKey?: string;
  baseUrl?: string;
  proxyUrl?: string;
  lastUsedAt?: string;
  note?: string;
}

export interface PoolTask {
  id: string;
  kind: 'image' | 'video' | 'tail-frame';
  provider: string;
  accountId?: string;
  canvasId?: string;
  nodeId?: string;
  prompt: string;
  aspectRatio: string;
  resolution?: string;
  duration: number;
  status: 'queued' | 'running' | 'done' | 'error' | 'stopped';
  progress: number;
  resultUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentConfig {
  activeProvider: 'openai' | 'anthropic' | 'codex' | 'local-planner';
  preset?: 'local-planner' | 'deepseek' | 'glm' | 'agnes' | 'anthropic' | 'openai' | 'codex' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  interfaceRouting?: {
    video: string;
    image: string;
    voice: string;
    text: string;
  };
}

export interface SkillItem {
  id: string;
  name: string;
  description: string;
  category: 'workflow' | 'storyboard' | 'voice' | 'publish' | 'custom';
  enabled: boolean;
  builtin: boolean;
  promptTemplate: string;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  tags: string[];
  prompt: string;
}

export interface VoiceJob {
  id: string;
  kind: 'tts' | 'asr' | 'dub';
  text?: string;
  voiceName: string;
  engine: 'local-qwen' | 'online-tts' | 'faster-whisper';
  status: 'queued' | 'running' | 'done' | 'error';
  outputUrl?: string;
  transcript?: string;
  createdAt: string;
}

export interface PublishAccount {
  id: string;
  platform: 'douyin' | 'tiktok' | 'xiaohongshu' | 'youtube' | 'bilibili';
  nickname: string;
  status: 'connected' | 'expired';
  lastSyncAt: string;
}

export interface PublishJob {
  id: string;
  accountId: string;
  platform: string;
  accountName: string;
  title: string;
  videoUrl: string;
  tags: string[];
  status: 'queued' | 'uploading' | 'published' | 'pending-check' | 'failed';
  createdAt: string;
  message?: string;
}

function readJson<T>(fileName: string, fallback: T): T {
  const filePath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    writeJson(fileName, fallback);
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(fileName: string, data: T): void {
  const filePath = path.join(DATA_DIR, fileName);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

const DEFAULT_CANVASES: CanvasProject[] = [
  {
    id: 'demo-coffee-ad',
    name: '精品咖啡广告分镜流程',
    description: '从剧本、分镜提示词、首图生成、视频生成到多段合成成片的完整工作流示例',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: 'n-script-1',
        type: 'museNode',
        position: { x: 60, y: 140 },
        data: {
          label: '品牌广告剧本',
          nodeType: 'script',
          content: '主题：手冲精品咖啡。\n镜头1：清晨阳光洒在木质吧台，研磨咖啡豆特写。\n镜头2：热水注入滤杯，细腻气泡翻涌升腾。\n镜头3：杯中琥珀色咖啡特写，品牌 Slogan 淡入。',
          status: 'done',
        },
      },
      {
        id: 'n-prompt-1',
        type: 'museNode',
        position: { x: 380, y: 60 },
        data: {
          label: '分镜1 提示词',
          nodeType: 'prompt',
          prompt: 'Morning sunlight streaming across a warm wooden coffee bar, close-up of freshly ground espresso beans, cinematic macro lens, 4k, film grain',
          aspectRatio: '16:9',
          status: 'done',
        },
      },
      {
        id: 'n-prompt-2',
        type: 'museNode',
        position: { x: 380, y: 260 },
        data: {
          label: '分镜2 提示词',
          nodeType: 'prompt',
          prompt: 'Slow motion pour-over coffee brewing in glass dripper, steam rising in golden backlight, shallow depth of field, commercial cinematography',
          aspectRatio: '16:9',
          status: 'done',
        },
      },
      {
        id: 'n-video-1',
        type: 'museNode',
        position: { x: 720, y: 60 },
        data: {
          label: '视频片段 1',
          nodeType: 'video',
          prompt: 'Morning sunlight streaming across a warm wooden coffee bar, close-up of freshly ground espresso beans',
          duration: 5,
          aspectRatio: '16:9',
          model: 'Muse-Video-Pro',
          status: 'idle',
        },
      },
      {
        id: 'n-video-2',
        type: 'museNode',
        position: { x: 720, y: 260 },
        data: {
          label: '视频片段 2',
          nodeType: 'video',
          prompt: 'Slow motion pour-over coffee brewing in glass dripper, steam rising in golden backlight',
          duration: 5,
          aspectRatio: '16:9',
          model: 'Muse-Video-Pro',
          status: 'idle',
        },
      },
      {
        id: 'n-merge-1',
        type: 'museNode',
        position: { x: 1080, y: 150 },
        data: {
          label: '成片合成导出',
          nodeType: 'merge',
          status: 'idle',
          aspectRatio: '16:9',
        },
      },
    ],
    edges: [
      { id: 'e-1', source: 'n-script-1', target: 'n-prompt-1', animated: true },
      { id: 'e-2', source: 'n-script-1', target: 'n-prompt-2', animated: true },
      { id: 'e-3', source: 'n-prompt-1', target: 'n-video-1', animated: true },
      { id: 'e-4', source: 'n-prompt-2', target: 'n-video-2', animated: true },
      { id: 'e-5', source: 'n-video-1', target: 'n-merge-1', animated: true },
      { id: 'e-6', source: 'n-video-2', target: 'n-merge-1', animated: true },
    ],
  },
];

const DEFAULT_POOL_ACCOUNTS: PoolAccount[] = [
  {
    id: 'acc-muse-1',
    provider: 'muse',
    name: 'Muse 主账号池 #1',
    mode: 'direct-api',
    status: 'active',
    quotaRemaining: 120,
    quotaTotal: 150,
    note: '默认直连账号（可在设置中填入真实凭证或本地模拟）',
  },
];

const DEFAULT_AGENT_CONFIG: AgentConfig = {
  activeProvider: (process.env.MUSEFLOW_AGENT_PROVIDER as AgentConfig['activeProvider']) || 'local-planner',
  preset: 'local-planner',
  baseUrl: process.env.MUSEFLOW_AGENT_BASE_URL || 'https://api.openai.com/v1',
  apiKey: process.env.MUSEFLOW_AGENT_API_KEY || '',
  model: process.env.MUSEFLOW_AGENT_MODEL || 'gpt-4o-mini',
  systemPrompt:
    '你是 MuseFlow 无限画布的「许愿池」全自动编排 Agent。根据用户一句话需求，规划剧本、分镜提示词、图片/视频节点以及合成节点，输出清晰的创作步骤。',
  interfaceRouting: {
    video: 'muse-video-直连池',
    image: 'muse-image-直连池',
    voice: '本机配音',
    text: 'Agent 自主编写',
  },
};

const DEFAULT_SKILLS: SkillItem[] = [
  {
    id: 'skill-auto-storyboard',
    name: '一句话全自动分镜成片',
    description: '自动拆分剧本为多段分镜提示词，生成视频节点并连线至成片合成节点',
    category: 'workflow',
    enabled: true,
    builtin: true,
    promptTemplate: '根据主题拆分 3-5 个连贯分镜，每个分镜附带英文电影级视觉提示词与建议时长。',
  },
  {
    id: 'skill-tail-continue',
    name: '尾帧续接剧情扩写',
    description: '提取上一段视频尾帧画面，自动续写下一段连贯剧情与运镜提示词',
    category: 'storyboard',
    enabled: true,
    builtin: true,
    promptTemplate: '保持上一镜头主体、光线与服装一致，推进下一秒动作与镜头语言。',
  },
  {
    id: 'skill-dub-replace',
    name: '智能换配音与字幕纠偏',
    description: '保留视频环境音的同时替换人声配音，并自动修正台词错别字',
    category: 'voice',
    enabled: true,
    builtin: true,
    promptTemplate: '优化口播文案节奏，适配指定音色进行配音合成。',
  },
  {
    id: 'skill-multi-publish',
    name: '多平台成片分发',
    description: '自动生成标题、标签并推送成片至抖音、TikTok、小红书、B站发布队列',
    category: 'publish',
    enabled: true,
    builtin: true,
    promptTemplate: '为成片撰写高转化标题、话题标签与简介。',
  },
];

const DEFAULT_PROMPTS: PromptTemplate[] = [
  {
    id: 'p-1',
    title: '电影级产品微距特写',
    category: '商业广告',
    tags: ['产品', '微距', '光影'],
    prompt: 'Extreme close-up commercial product shot, luxury perfume bottle on wet obsidian stone, golden rim lighting, volumetric mist, 85mm macro lens, 8k',
  },
  {
    id: 'p-2',
    title: '赛博朋克雨夜霓虹街景',
    category: '科幻视觉',
    tags: ['赛博朋克', '雨夜', '霓虹'],
    prompt: 'Cyberpunk rainy alley at night, glowing neon signs reflecting on wet asphalt, lone figure with translucent umbrella, anamorphic lens flare, cinematic',
  },
  {
    id: 'p-3',
    title: '清晨森林光束治愈空镜',
    category: '自然风景',
    tags: ['森林', '晨雾', '治愈'],
    prompt: 'Sunbeams piercing through misty ancient pine forest at dawn, floating dust motes, gentle camera glide forward, peaceful atmosphere, 4k',
  },
  {
    id: 'p-4',
    title: '国风仙侠水墨山水',
    category: '东方美学',
    tags: ['国风', '水墨', '仙侠'],
    prompt: 'Traditional Chinese ink wash landscape brought to life, floating misty mountain peaks, ancient pavilion, crane flying across clouds, ethereal lighting',
  },
  {
    id: 'p-5',
    title: '口播短视频高质感演播室',
    category: '人物口播',
    tags: ['口播', '棚拍', '人物'],
    prompt: 'Modern minimalist creator studio, soft key light, warm practical lamp in background, presenter speaking confidently to camera, shallow depth of field',
  },
];

const DEFAULT_PUBLISH_ACCOUNTS: PublishAccount[] = [
  {
    id: 'pub-dy-1',
    platform: 'douyin',
    nickname: 'MuseFlow 官方演示号',
    status: 'connected',
    lastSyncAt: new Date().toISOString(),
  },
  {
    id: 'pub-xhs-1',
    platform: 'xiaohongshu',
    nickname: '创意视觉实验室',
    status: 'connected',
    lastSyncAt: new Date().toISOString(),
  },
];

export const db = {
  getCanvases: (): CanvasProject[] => readJson('canvases.json', DEFAULT_CANVASES),
  saveCanvases: (items: CanvasProject[]) => writeJson('canvases.json', items),

  getPoolAccounts: (): PoolAccount[] => readJson('pool-accounts.json', DEFAULT_POOL_ACCOUNTS),
  savePoolAccounts: (items: PoolAccount[]) => writeJson('pool-accounts.json', items),

  getPoolTasks: (): PoolTask[] => readJson('pool-tasks.json', []),
  savePoolTasks: (items: PoolTask[]) => writeJson('pool-tasks.json', items),

  getAgentConfig: (): AgentConfig => readJson('agent-config.json', DEFAULT_AGENT_CONFIG),
  saveAgentConfig: (cfg: AgentConfig) => writeJson('agent-config.json', cfg),

  getSkills: (): SkillItem[] => readJson('skills.json', DEFAULT_SKILLS),
  saveSkills: (items: SkillItem[]) => writeJson('skills.json', items),

  getPrompts: (): PromptTemplate[] => readJson('prompts.json', DEFAULT_PROMPTS),
  savePrompts: (items: PromptTemplate[]) => writeJson('prompts.json', items),

  getVoiceJobs: (): VoiceJob[] => readJson('voice-jobs.json', []),
  saveVoiceJobs: (items: VoiceJob[]) => writeJson('voice-jobs.json', items),

  getPublishAccounts: (): PublishAccount[] => readJson('publish-accounts.json', DEFAULT_PUBLISH_ACCOUNTS),
  savePublishAccounts: (items: PublishAccount[]) => writeJson('publish-accounts.json', items),

  getPublishJobs: (): PublishJob[] => readJson('publish-jobs.json', []),
  savePublishJobs: (items: PublishJob[]) => writeJson('publish-jobs.json', items),
};
