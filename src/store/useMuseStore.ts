import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import { create } from 'zustand';
import { api } from '../api';
import type { CanvasProject, MuseNodeData, NodeKind } from '../types';

export type NavTab =
  | 'workbench'
  | 'canvas'
  | 'image-studio'
  | 'pool'
  | 'prompts'
  | 'voice'
  | 'publisher'
  | 'settings';

interface HistorySnapshot {
  nodes: Node<MuseNodeData>[];
  edges: Edge[];
}

interface MuseState {
  activeTab: NavTab;
  theme: 'dark' | 'light';
  canvases: CanvasProject[];
  activeCanvasId: string | null;
  nodes: Node<MuseNodeData>[];
  edges: Edge[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  attachedNodeIds: string[];
  agentDrawerOpen: boolean;
  toast: string | null;

  setActiveTab: (tab: NavTab) => void;
  toggleTheme: () => void;
  setAgentDrawerOpen: (open: boolean) => void;
  showToast: (msg: string) => void;

  attachNodeToAgent: (id: string) => void;
  detachNodeFromAgent: (id: string) => void;

  loadCanvases: () => Promise<void>;
  openCanvas: (id: string) => void;
  createAndOpenCanvas: (name: string, description?: string) => Promise<void>;
  deleteCanvas: (id: string) => Promise<void>;
  saveActiveCanvas: () => Promise<void>;
  backupActiveCanvas: () => Promise<void>;

  undo: () => void;
  redo: () => void;

  onNodesChange: (changes: NodeChange<Node<MuseNodeData>>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;

  addNode: (nodeType: NodeKind, overrides?: Partial<MuseNodeData>, position?: { x: number; y: number }) => string;
  updateNodeData: (id: string, patch: Partial<MuseNodeData>) => void;
  deleteNode: (id: string) => void;

  runNodeGeneration: (id: string) => Promise<void>;
  stopNodeGeneration: (id: string) => Promise<void>;
  refreshNodeTaskStatus: (id: string) => Promise<void>;
  runMergeNode: (id: string) => Promise<void>;
  continueTailFrame: (videoNodeId: string) => Promise<void>;
  applyAgentPlan: (
    plannedNodes: Array<{
      tempId: string;
      label: string;
      nodeType: NodeKind;
      content?: string;
      prompt?: string;
      duration?: number;
      aspectRatio?: string;
      resolution?: '480p' | '720p' | '1080p';
      x: number;
      y: number;
    }>,
    plannedEdges: Array<{ sourceTempId?: string; existingSourceId?: string; targetTempId: string }>,
    autoRun?: boolean
  ) => Promise<void>;
}

const DEFAULT_LABELS: Record<NodeKind, string> = {
  script: '剧本节点',
  prompt: '提示词节点',
  storyboard: '分镜节点',
  image: '图片节点',
  video: '视频节点',
  audio: '配音节点',
  config: '生成配置',
  group: '节点分组',
  merge: '成片合成',
};

function snapshot(state: MuseState): HistorySnapshot {
  return {
    nodes: structuredClone(state.nodes),
    edges: structuredClone(state.edges),
  };
}

export const useMuseStore = create<MuseState>((set, get) => ({
  activeTab: 'workbench',
  theme: 'dark',
  canvases: [],
  activeCanvasId: null,
  nodes: [],
  edges: [],
  past: [],
  future: [],
  attachedNodeIds: [],
  agentDrawerOpen: true,
  toast: null,

  setActiveTab: (tab) => set({ activeTab: tab }),

  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      document.documentElement.classList.toggle('light', next === 'light');
      return { theme: next };
    }),

  setAgentDrawerOpen: (open) => set({ agentDrawerOpen: open }),

  showToast: (msg) => {
    set({ toast: msg });
    setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 3200);
  },

  attachNodeToAgent: (id) => {
    const cur = get().attachedNodeIds;
    if (!cur.includes(id)) {
      set({ attachedNodeIds: [...cur, id], agentDrawerOpen: true });
      get().showToast('已将该节点加入许愿池对话上下文');
    } else {
      set({ agentDrawerOpen: true });
    }
  },

  detachNodeFromAgent: (id) =>
    set({ attachedNodeIds: get().attachedNodeIds.filter((x) => x !== id) }),

  loadCanvases: async () => {
    const canvases = await api.getCanvases();
    const currentId = get().activeCanvasId;
    const first = canvases.find((c) => c.id === currentId) ?? canvases[0] ?? null;
    set({
      canvases,
      activeCanvasId: first?.id ?? null,
      nodes: (first?.nodes ?? []) as Node<MuseNodeData>[],
      edges: (first?.edges ?? []) as Edge[],
      past: [],
      future: [],
    });
  },

  openCanvas: (id) => {
    const target = get().canvases.find((c) => c.id === id);
    if (!target) return;
    set({
      activeCanvasId: target.id,
      nodes: target.nodes as Node<MuseNodeData>[],
      edges: target.edges as Edge[],
      past: [],
      future: [],
      attachedNodeIds: [],
      activeTab: 'canvas',
    });
  },

  createAndOpenCanvas: async (name, description = '') => {
    const created = await api.createCanvas({ name, description, nodes: [], edges: [] });
    set((s) => ({
      canvases: [created, ...s.canvases],
      activeCanvasId: created.id,
      nodes: [],
      edges: [],
      past: [],
      future: [],
      attachedNodeIds: [],
      activeTab: 'canvas',
    }));
    get().showToast(`已创建画布「${created.name}」`);
  },

  deleteCanvas: async (id) => {
    await api.deleteCanvas(id);
    const remaining = get().canvases.filter((c) => c.id !== id);
    const next = remaining[0] ?? null;
    set({
      canvases: remaining,
      activeCanvasId: next?.id ?? null,
      nodes: (next?.nodes ?? []) as Node<MuseNodeData>[],
      edges: (next?.edges ?? []) as Edge[],
    });
    get().showToast('画布已删除');
  },

  saveActiveCanvas: async () => {
    const { activeCanvasId, nodes, edges, canvases } = get();
    if (!activeCanvasId) return;
    const updated = await api.updateCanvas(activeCanvasId, {
      nodes: nodes as CanvasProject['nodes'],
      edges: edges as CanvasProject['edges'],
    });
    set({
      canvases: canvases.map((c) => (c.id === updated.id ? updated : c)),
    });
    get().showToast('画布已保存');
  },

  backupActiveCanvas: async () => {
    const { activeCanvasId } = get();
    if (!activeCanvasId) return;
    await get().saveActiveCanvas();
    const res = await api.backupCanvas(activeCanvasId);
    get().showToast(`已备份至 ${res.backupFile}`);
  },

  undo: () => {
    const { past, future } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      past: past.slice(0, -1),
      future: [snapshot(get()), ...future].slice(0, 30),
      nodes: prev.nodes,
      edges: prev.edges,
    });
  },

  redo: () => {
    const { past, future } = get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      past: [...past, snapshot(get())].slice(-30),
      future: future.slice(1),
      nodes: next.nodes,
      edges: next.edges,
    });
  },

  onNodesChange: (changes) => set({ nodes: applyNodeChanges(changes, get().nodes) }),
  onEdgesChange: (changes) => set({ edges: applyEdgeChanges(changes, get().edges) }),
  onConnect: (connection) =>
    set({
      past: [...get().past, snapshot(get())].slice(-30),
      future: [],
      edges: addEdge({ ...connection, animated: true }, get().edges),
    }),

  addNode: (nodeType, overrides = {}, position) => {
    const id = `n-${nodeType}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const count = get().nodes.length;
    const pos = position ?? { x: 120 + (count % 4) * 300, y: 100 + Math.floor(count / 4) * 240 };
    const newNode: Node<MuseNodeData> = {
      id,
      type: 'museNode',
      position: pos,
      data: {
        label: DEFAULT_LABELS[nodeType],
        nodeType,
        aspectRatio: '16:9',
        resolution: '720p',
        generationMode: 'first-last-frame',
        imageCount: 1,
        duration: 5,
        status: 'idle',
        ...overrides,
      },
    };
    set({
      past: [...get().past, snapshot(get())].slice(-30),
      future: [],
      nodes: [...get().nodes, newNode],
    });
    return id;
  },

  updateNodeData: (id, patch) =>
    set({
      nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
    }),

  deleteNode: (id) =>
    set({
      past: [...get().past, snapshot(get())].slice(-30),
      future: [],
      nodes: get().nodes.filter((n) => n.id !== id),
      edges: get().edges.filter((e) => e.source !== id && e.target !== id),
      attachedNodeIds: get().attachedNodeIds.filter((x) => x !== id),
    }),

  runNodeGeneration: async (id) => {
    const { nodes, edges, activeCanvasId, updateNodeData, showToast } = get();
    const node = nodes.find((n) => n.id === id);
    if (!node) return;

    const upstreamIds = edges.filter((e) => e.target === id).map((e) => e.source);
    const upstreamNodes = nodes.filter((n) => upstreamIds.includes(n.id));
    const configNode = upstreamNodes.find((n) => n.data.nodeType === 'config');
    const promptNode = upstreamNodes.find((n) => n.data.prompt || n.data.content);

    const prompt =
      node.data.prompt || promptNode?.data.prompt || promptNode?.data.content || node.data.label;
    const aspectRatio = node.data.aspectRatio || configNode?.data.aspectRatio || '16:9';
    const resolution = node.data.resolution || configNode?.data.resolution || '720p';
    const duration = node.data.duration || configNode?.data.duration || 5;

    updateNodeData(id, { status: 'running', progress: 30, error: undefined });
    try {
      const task = await api.createPoolTask({
        kind: node.data.nodeType === 'image' ? 'image' : 'video',
        provider: 'auto',
        prompt,
        aspectRatio,
        resolution,
        duration,
        canvasId: activeCanvasId ?? undefined,
        nodeId: id,
      });

      if (task.status === 'done' && task.resultUrl) {
        updateNodeData(id, { status: 'done', progress: 100, mediaUrl: task.resultUrl, taskId: task.id });
        showToast(`${node.data.label} 生成完成`);
      } else {
        updateNodeData(id, { status: 'error', error: task.error || '生成失败', taskId: task.id });
      }
    } catch (err) {
      updateNodeData(id, { status: 'error', error: err instanceof Error ? err.message : '生成异常' });
    }
  },

  stopNodeGeneration: async (id) => {
    const node = get().nodes.find((n) => n.id === id);
    if (node?.data.taskId) {
      await api.stopPoolTask(node.data.taskId).catch(() => {});
    }
    get().updateNodeData(id, { status: 'idle', progress: 0 });
    get().showToast('已停止生成');
  },

  refreshNodeTaskStatus: async (id) => {
    const node = get().nodes.find((n) => n.id === id);
    if (!node?.data.taskId) {
      get().showToast('该节点暂无任务 ID');
      return;
    }
    const task = await api.getPoolTask(node.data.taskId);
    get().updateNodeData(id, {
      status: task.status === 'stopped' ? 'idle' : task.status,
      progress: task.progress,
      mediaUrl: task.resultUrl ?? node.data.mediaUrl,
    });
    get().showToast(`任务状态：${task.status} (${task.progress}%)`);
  },

  runMergeNode: async (id) => {
    const { nodes, edges, updateNodeData, showToast } = get();
    const mergeNode = nodes.find((n) => n.id === id);
    if (!mergeNode) return;

    const incomingIds = edges.filter((e) => e.target === id).map((e) => e.source);
    const videoNodes = nodes.filter(
      (n) => incomingIds.includes(n.id) && n.data.mediaUrl && (n.data.nodeType === 'video' || n.data.nodeType === 'merge')
    );

    if (videoNodes.length === 0) {
      showToast('请先将至少 1 个已生成的视频节点连线到合成节点');
      return;
    }

    updateNodeData(id, { status: 'running', progress: 40, error: undefined });
    try {
      const clips = videoNodes.map((vn) => ({
        url: vn.data.mediaUrl!,
        trimStart: vn.data.trimStart,
        trimEnd: vn.data.trimEnd,
      }));
      const res = await api.mergeVideos(clips, mergeNode.data.aspectRatio || '16:9');
      updateNodeData(id, { status: 'done', progress: 100, mediaUrl: res.outputUrl });
      showToast('成片合成导出成功！');
    } catch (err) {
      updateNodeData(id, { status: 'error', error: err instanceof Error ? err.message : '合成失败' });
    }
  },

  continueTailFrame: async (videoNodeId) => {
    const { nodes, addNode, showToast } = get();
    const sourceNode = nodes.find((n) => n.id === videoNodeId);
    if (!sourceNode?.data.mediaUrl) return;

    try {
      const { frameUrl } = await api.extractTailFrame(sourceNode.data.mediaUrl);
      const imgId = addNode(
        'image',
        {
          label: `${sourceNode.data.label} · 尾帧`,
          mediaUrl: frameUrl,
          status: 'done',
        },
        { x: sourceNode.position.x + 340, y: sourceNode.position.y - 40 }
      );
      const nextVidId = addNode(
        'video',
        {
          label: `${sourceNode.data.label} · 续接视频`,
          prompt: `${sourceNode.data.prompt || 'Continue scene'}, smooth continuation from last frame`,
          duration: sourceNode.data.duration || 5,
          aspectRatio: sourceNode.data.aspectRatio || '16:9',
          resolution: sourceNode.data.resolution || '720p',
        },
        { x: sourceNode.position.x + 680, y: sourceNode.position.y }
      );
      set({
        edges: [
          ...get().edges,
          { id: `e-${Date.now()}-1`, source: videoNodeId, target: imgId, animated: true },
          { id: `e-${Date.now()}-2`, source: imgId, target: nextVidId, animated: true },
        ],
      });
      showToast('已提取尾帧并创建续接视频节点');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '尾帧续接失败');
    }
  },

  applyAgentPlan: async (plannedNodes, plannedEdges, autoRun = false) => {
    const { addNode, runNodeGeneration, showToast } = get();
    const idMap = new Map<string, string>();
    const videoIds: string[] = [];

    for (const pn of plannedNodes) {
      const realId = addNode(
        pn.nodeType,
        {
          label: pn.label,
          content: pn.content,
          prompt: pn.prompt,
          duration: pn.duration ?? 5,
          aspectRatio: pn.aspectRatio ?? '16:9',
          resolution: pn.resolution ?? '720p',
        },
        { x: pn.x, y: pn.y }
      );
      idMap.set(pn.tempId, realId);
      if (pn.nodeType === 'video') videoIds.push(realId);
    }

    const newEdges: Edge[] = [];
    for (const pe of plannedEdges) {
      const source = pe.existingSourceId ?? (pe.sourceTempId ? idMap.get(pe.sourceTempId) : undefined);
      const target = idMap.get(pe.targetTempId);
      if (source && target) {
        newEdges.push({
          id: `e-${source}-${target}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          source,
          target,
          animated: true,
        });
      }
    }
    set({ edges: [...get().edges, ...newEdges] });
    showToast(`许愿池 Agent 已在画布生成 ${plannedNodes.length} 个节点`);

    if (autoRun && videoIds.length > 0) {
      await Promise.all(videoIds.map((vid) => runNodeGeneration(vid)));
    }
  },
}));
