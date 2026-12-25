export type NodeKind =
  | 'script'
  | 'prompt'
  | 'storyboard'
  | 'image'
  | 'video'
  | 'audio'
  | 'config'
  | 'group'
  | 'merge';

export interface MuseNodeData extends Record<string, unknown> {
  label: string;
  nodeType: NodeKind;
  content?: string;
  prompt?: string;
  negativePrompt?: string;
  model?: string;
  aspectRatio?: string;
  resolution?: '480p' | '720p' | '1080p';
  customWidth?: number;
  customHeight?: number;
  generationMode?: 'first-last-frame' | 'omni-reference';
  imageCount?: number;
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
  taskId?: string;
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
    data: MuseNodeData;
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

export interface MediaAsset {
  name: string;
  url: string;
  size: number;
  kind: 'image' | 'video' | 'audio';
  folder?: string;
  updatedAt: string;
}

export interface HealthInfo {
  product: string;
  version: string;
  status: string;
  port: number;
  ffmpeg: { available: boolean; ffmpegPath: string; version?: string };
  services: Record<string, string>;
}
