import type {
  AgentConfig,
  CanvasProject,
  HealthInfo,
  MediaAsset,
  PoolAccount,
  PoolTask,
  PromptTemplate,
  PublishAccount,
  PublishJob,
  SkillItem,
  VoiceJob,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: resp.statusText }));
    throw new Error(err.error || `请求失败 (${resp.status})`);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<HealthInfo>('/api/health'),

  getCanvases: () => request<CanvasProject[]>('/api/canvases'),
  createCanvas: (payload: Partial<CanvasProject>) =>
    request<CanvasProject>('/api/canvases', { method: 'POST', body: JSON.stringify(payload) }),
  updateCanvas: (id: string, payload: Partial<CanvasProject>) =>
    request<CanvasProject>(`/api/canvases/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCanvas: (id: string) => request<{ ok: boolean }>(`/api/canvases/${id}`, { method: 'DELETE' }),
  backupCanvas: (id: string) => request<{ ok: boolean; backupFile: string }>(`/api/canvases/${id}/backup`, { method: 'POST' }),

  getMedia: () => request<MediaAsset[]>('/api/media'),
  uploadMedia: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ url: string; filename: string; duration: number }>('/api/media/upload', {
      method: 'POST',
      body: fd,
    });
  },
  importMediaUrl: (url: string, kind: 'video' | 'image' = 'video') =>
    request<{ url: string; sourceUrl: string; imported: boolean }>('/api/media/import-url', {
      method: 'POST',
      body: JSON.stringify({ url, kind }),
    }),

  getPoolAccounts: () => request<PoolAccount[]>('/api/pool/accounts'),
  createPoolAccount: (payload: Partial<PoolAccount>) =>
    request<PoolAccount>('/api/pool/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  deletePoolAccount: (id: string) => request<{ ok: boolean }>(`/api/pool/accounts/${id}`, { method: 'DELETE' }),
  getPoolTasks: () => request<PoolTask[]>('/api/pool/tasks'),
  getPoolTask: (id: string) => request<PoolTask>(`/api/pool/tasks/${id}`),
  stopPoolTask: (id: string) => request<PoolTask>(`/api/pool/tasks/${id}/stop`, { method: 'POST' }),
  createPoolTask: (payload: {
    kind: 'image' | 'video';
    provider?: string;
    prompt: string;
    aspectRatio?: string;
    resolution?: string;
    duration?: number;
    canvasId?: string;
    nodeId?: string;
  }) => request<PoolTask>('/api/pool/tasks', { method: 'POST', body: JSON.stringify(payload) }),

  mergeVideos: (clips: Array<{ url: string; trimStart?: number; trimEnd?: number }>, aspectRatio = '16:9') =>
    request<{ ok: boolean; outputUrl: string }>('/api/export/merge', {
      method: 'POST',
      body: JSON.stringify({ clips, aspectRatio }),
    }),
  extractTailFrame: (videoUrl: string) =>
    request<{ ok: boolean; frameUrl: string }>('/api/export/tail-frame', {
      method: 'POST',
      body: JSON.stringify({ videoUrl }),
    }),
  dubVideo: (videoUrl: string, audioUrl: string, keepAmbience = true) =>
    request<{ ok: boolean; outputUrl: string }>('/api/export/dub', {
      method: 'POST',
      body: JSON.stringify({ videoUrl, audioUrl, keepAmbience }),
    }),

  getAgentConfig: () => request<AgentConfig>('/api/agent/config'),
  updateAgentConfig: (cfg: Partial<AgentConfig>) =>
    request<AgentConfig>('/api/agent/config', { method: 'PUT', body: JSON.stringify(cfg) }),
  testAgentConnection: (cfg: { activeProvider: string; baseUrl: string; apiKey: string; model: string }) =>
    request<{ ok: boolean; message: string }>('/api/agent/test', { method: 'POST', body: JSON.stringify(cfg) }),
  chatAgent: (
    message: string,
    canvasSummary?: { name: string; nodeCount: number },
    attachedNodes: Array<{ id: string; label: string; nodeType: string; mediaUrl?: string; prompt?: string }> = []
  ) =>
    request<{
      reply: string;
      nodes: Array<{
        tempId: string;
        label: string;
        nodeType: 'script' | 'prompt' | 'storyboard' | 'image' | 'video' | 'audio' | 'config' | 'group' | 'merge';
        content?: string;
        prompt?: string;
        duration?: number;
        aspectRatio?: string;
        resolution?: '480p' | '720p' | '1080p';
        x: number;
        y: number;
      }>;
      edges: Array<{ sourceTempId?: string; existingSourceId?: string; targetTempId: string }>;
      autoRunVideoNodes?: boolean;
      fanOutBatch?: boolean;
    }>('/api/agent/chat', { method: 'POST', body: JSON.stringify({ message, canvasSummary, attachedNodes }) }),

  getSkills: () => request<SkillItem[]>('/api/agent/skills'),
  toggleSkill: (id: string, enabled: boolean) =>
    request<SkillItem>(`/api/agent/skills/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),

  getPrompts: (q = '', category = '') =>
    request<PromptTemplate[]>(`/api/prompts?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`),

  getVoiceJobs: () => request<VoiceJob[]>('/api/voice/jobs'),
  createTtsJob: (payload: { text: string; voiceName: string; engine: string }) =>
    request<VoiceJob>('/api/voice/tts', { method: 'POST', body: JSON.stringify(payload) }),
  createAsrJob: (file?: File, hintText?: string) => {
    const fd = new FormData();
    if (file) fd.append('audio', file);
    if (hintText) fd.append('hintText', hintText);
    return request<VoiceJob>('/api/voice/asr', { method: 'POST', body: fd });
  },

  getPublishAccounts: () => request<PublishAccount[]>('/api/publisher/accounts'),
  createPublishAccount: (payload: { platform: string; nickname: string }) =>
    request<PublishAccount>('/api/publisher/accounts', { method: 'POST', body: JSON.stringify(payload) }),
  getPublishJobs: () => request<PublishJob[]>('/api/publisher/jobs'),
  createPublishJob: (payload: { accountId: string; title: string; videoUrl: string; tags: string[] }) =>
    request<PublishJob>('/api/publisher/jobs', { method: 'POST', body: JSON.stringify(payload) }),
};
