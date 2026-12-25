import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeTypes,
} from '@xyflow/react';
import {
  Archive,
  Bot,
  Box,
  Clapperboard,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Mic,
  PanelLeft,
  Plus,
  Redo2,
  Save,
  Search,
  Send,
  Sliders,
  Sparkles,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { type DragEvent, useEffect, useState } from 'react';
import { api } from '../api';
import { useMuseStore } from '../store/useMuseStore';
import type { MediaAsset, NodeKind, PromptTemplate } from '../types';
import { CanvasNode } from './CanvasNode';

const nodeTypes: NodeTypes = {
  museNode: CanvasNode,
};

const QUICK_ADD_BUTTONS: Array<{ kind: NodeKind; label: string; icon: typeof FileText }> = [
  { kind: 'script', label: '文本/剧本', icon: FileText },
  { kind: 'storyboard', label: '分镜', icon: Clapperboard },
  { kind: 'prompt', label: '提示词', icon: Sparkles },
  { kind: 'image', label: '图片', icon: ImageIcon },
  { kind: 'video', label: '视频', icon: Film },
  { kind: 'audio', label: '音频', icon: Mic },
  { kind: 'config', label: '生成配置', icon: Sliders },
  { kind: 'group', label: '组', icon: Box },
  { kind: 'merge', label: '合成', icon: Layers },
];

const QUICK_WISH_TEMPLATES = [
  '把这条视频拆段复制',
  '按剧本一段一段续接视频',
  '给这段文案配音我的声音',
  '把选中的镜头合成视频',
];

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

function CanvasInner() {
  const {
    canvases,
    activeCanvasId,
    nodes,
    edges,
    past,
    future,
    attachedNodeIds,
    detachNodeFromAgent,
    onNodesChange,
    onEdgesChange,
    onConnect,
    addNode,
    undo,
    redo,
    saveActiveCanvas,
    backupActiveCanvas,
    agentDrawerOpen,
    setAgentDrawerOpen,
    applyAgentPlan,
    showToast,
  } = useMuseStore();

  const { zoomIn, zoomOut, fitView, screenToFlowPosition } = useReactFlow();

  const activeCanvas = canvases.find((c) => c.id === activeCanvasId);

  // Left 3-tab panel state
  const [leftOpen, setLeftOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<'elements' | 'assets' | 'prompts'>('elements');
  const [nodeSearch, setNodeSearch] = useState('');
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [prompts, setPrompts] = useState<PromptTemplate[]>([]);

  // Import from link modal
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);

  // Wishing Pool Agent state
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: '你好！我是 MuseFlow「许愿池」Agent。支持一句话编排、10 路并行扇出批量生成（如“生成10套不同穿搭视频，直接开始”），也支持引用画布节点后继续创作。',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [routingOpen, setRoutingOpen] = useState(false);
  const [routing, setRouting] = useState({
    video: 'muse-video-直连池',
    image: 'muse-image-直连池',
    voice: '本机配音',
    text: 'Agent 自主编写',
  });

  useEffect(() => {
    if (leftTab === 'assets') {
      api.getMedia().then(setAssets).catch(() => {});
    } else if (leftTab === 'prompts') {
      api.getPrompts().then(setPrompts).catch(() => {});
    }
  }, [leftTab]);

  useEffect(() => {
    api.getAgentConfig().then((c) => {
      if (c.interfaceRouting) setRouting(c.interfaceRouting);
    }).catch(() => {});
  }, []);

  const handleSendAgent = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    if (!overrideText) setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);
    try {
      const attachedNodes = nodes
        .filter((n) => attachedNodeIds.includes(n.id))
        .map((n) => ({
          id: n.id,
          label: n.data.label,
          nodeType: n.data.nodeType,
          mediaUrl: n.data.mediaUrl,
          prompt: n.data.prompt,
        }));

      const res = await api.chatAgent(
        text,
        { name: activeCanvas?.name ?? '未命名画布', nodeCount: nodes.length },
        attachedNodes
      );
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
      if (res.nodes.length > 0) {
        await applyAgentPlan(res.nodes, res.edges, res.autoRunVideoNodes);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent 请求失败';
      setMessages((prev) => [...prev, { role: 'assistant', text: `出错了：${msg}` }]);
      showToast(msg);
    } finally {
      setSending(false);
    }
  };

  const handleDropFiles = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    try {
      const uploaded = await api.uploadMedia(file);
      const kind: NodeKind = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';
      addNode(kind, { label: file.name, mediaUrl: uploaded.url, status: 'done' }, pos);
      showToast(`已拖入素材：${file.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '拖入上传失败');
    }
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim() || importing) return;
    setImporting(true);
    try {
      const res = await api.importMediaUrl(importUrl.trim(), 'video');
      addNode('video', { label: '链接导入参考视频', mediaUrl: res.url, status: 'done' });
      setImportOpen(false);
      setImportUrl('');
      showToast('已从链接导入参考素材到画布');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败');
    } finally {
      setImporting(false);
    }
  };

  const filteredNodes = nodes.filter((n) =>
    n.data.label.toLowerCase().includes(nodeSearch.trim().toLowerCase())
  );

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/90 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLeftOpen(!leftOpen)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800"
            title="切换左侧面板"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-zinc-100">
            {activeCanvas?.name ?? '未选择画布'}
          </span>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
            {nodes.length} 节点 · {edges.length} 连线
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Link2 className="h-3.5 w-3.5 text-sky-400" />
            从链接导入
          </button>
          <button
            type="button"
            onClick={saveActiveCanvas}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
          >
            <Save className="h-3.5 w-3.5 text-emerald-400" />
            保存
          </button>
          <button
            type="button"
            onClick={backupActiveCanvas}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800"
          >
            <Archive className="h-3.5 w-3.5 text-amber-400" />
            备份
          </button>
          <button
            type="button"
            onClick={() => setAgentDrawerOpen(!agentDrawerOpen)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              agentDrawerOpen
                ? 'bg-violet-600 text-white'
                : 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            许愿池
          </button>
        </div>
      </div>

      {/* Main Workspace: Left 3-tab Panel + React Flow + Right Agent Drawer */}
      <div className="relative flex flex-1 overflow-hidden">
        {leftOpen && (
          <aside className="flex w-64 flex-col border-r border-zinc-800 bg-zinc-950/95 text-xs">
            <div className="grid grid-cols-3 border-b border-zinc-800">
              {[
                { id: 'elements' as const, label: '画布' },
                { id: 'assets' as const, label: '资产' },
                { id: 'prompts' as const, label: '提示词' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`py-2.5 text-center font-medium transition ${
                    leftTab === t.id
                      ? 'border-b-2 border-violet-500 text-violet-300'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {leftTab === 'elements' && (
              <div className="flex flex-1 flex-col overflow-hidden p-2.5 space-y-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                  <input
                    value={nodeSearch}
                    onChange={(e) => setNodeSearch(e.target.value)}
                    placeholder="搜索节点..."
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 pl-8 pr-2 text-xs text-zinc-200 outline-none focus:border-violet-500"
                  />
                </div>
                <div className="flex-1 space-y-1.5 overflow-y-auto">
                  {filteredNodes.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => fitView({ nodes: [{ id: n.id }], duration: 300 })}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-2.5 py-2 hover:border-violet-500/40"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-200">{n.data.label}</div>
                        <div className="text-[10px] text-zinc-500">{n.data.nodeType}</div>
                      </div>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                        定位
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {leftTab === 'assets' && (
              <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                {assets.length === 0 ? (
                  <div className="py-8 text-center text-zinc-500">
                    暂无本地资产，可直接拖入文件到画布
                  </div>
                ) : (
                  assets.map((a) => (
                    <div
                      key={a.name}
                      className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 p-2"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-medium text-zinc-200">{a.name}</div>
                        <div className="text-[10px] text-zinc-500">{a.kind}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          addNode(a.kind, { label: a.name, mediaUrl: a.url, status: 'done' });
                          showToast(`已插入资产 ${a.name}`);
                        }}
                        className="shrink-0 rounded bg-violet-600/20 px-2 py-1 text-[10px] text-violet-300 hover:bg-violet-600 hover:text-white"
                      >
                        +画布
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {leftTab === 'prompts' && (
              <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
                {prompts.map((p) => (
                  <div key={p.id} className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-200">{p.title}</span>
                      <button
                        type="button"
                        onClick={() => {
                          addNode('prompt', { label: p.title, prompt: p.prompt });
                          showToast(`已插入提示词「${p.title}」`);
                        }}
                        className="rounded bg-violet-600/20 px-1.5 py-0.5 text-[10px] text-violet-300 hover:bg-violet-600 hover:text-white"
                      >
                        +插入
                      </button>
                    </div>
                    <p className="line-clamp-2 text-[11px] text-zinc-400">{p.prompt}</p>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* Flow Canvas */}
        <div
          className="relative flex-1"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDropFiles}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            className="h-full w-full"
          >
            <Background gap={20} size={1} color="#27272a" />
            <Controls />
            <MiniMap zoomable pannable />
          </ReactFlow>

          {/* Bottom Floating Toolbar */}
          <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-zinc-800 bg-zinc-950/95 px-2.5 py-1.5 shadow-2xl backdrop-blur">
            <button
              type="button"
              disabled={past.length === 0}
              onClick={undo}
              className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
              title="撤销"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={redo}
              className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
              title="重做"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-zinc-800" />
            <button
              type="button"
              onClick={() => zoomOut()}
              className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800"
              title="缩小"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitView()}
              className="rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              title="适应画布"
            >
              适应
            </button>
            <button
              type="button"
              onClick={() => zoomIn()}
              className="rounded-lg p-1.5 text-zinc-300 hover:bg-zinc-800"
              title="放大"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <div className="mx-1 h-4 w-px bg-zinc-800" />
            {QUICK_ADD_BUTTONS.map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.kind}
                  type="button"
                  onClick={() => addNode(btn.kind)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 hover:text-violet-300"
                  title={`添加${btn.label}`}
                >
                  <Icon className="h-3.5 w-3.5 text-violet-400" />
                  <span className="hidden lg:inline">{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Wishing Pool Agent Drawer */}
        {agentDrawerOpen && (
          <aside className="flex w-88 flex-col border-l border-zinc-800 bg-zinc-950/95 backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-semibold text-zinc-100">许愿池 Agent</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setMessages([
                      { role: 'assistant', text: '已开启新许愿会话，请告诉我你想创作的内容！' },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
                >
                  <Plus className="h-3 w-3" />
                  许新愿
                </button>
                <button
                  type="button"
                  onClick={() => setRoutingOpen(!routingOpen)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                >
                  生成接口
                </button>
                <button
                  type="button"
                  onClick={() => setAgentDrawerOpen(false)}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {routingOpen && (
              <div className="border-b border-zinc-800 bg-zinc-900/70 p-3 text-[11px] space-y-1.5">
                <div className="font-semibold text-zinc-200">生成接口路由</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <span className="text-zinc-500">视频：</span>
                    <span className="text-zinc-200">{routing.video}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">图片：</span>
                    <span className="text-zinc-200">{routing.image}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">配音：</span>
                    <span className="text-zinc-200">{routing.voice}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">文本：</span>
                    <span className="text-zinc-200">{routing.text}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Quick wish templates */}
            <div className="flex flex-wrap gap-1.5 border-b border-zinc-800/80 p-2.5">
              {QUICK_WISH_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => handleSendAgent(tpl)}
                  className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[10px] text-zinc-300 hover:border-violet-500/50 hover:text-violet-300"
                >
                  {tpl}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3 leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 border border-violet-500/30 bg-violet-600/20 text-violet-100'
                      : 'mr-2 border border-zinc-800 bg-zinc-900 text-zinc-200'
                  }`}
                >
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {m.role === 'user' ? '你' : 'MuseFlow Agent'}
                  </div>
                  <div className="whitespace-pre-wrap">{m.text}</div>
                </div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-zinc-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
                  <span>正在编排画布工作流...</span>
                </div>
              )}
            </div>

            {/* Attached context nodes */}
            {attachedNodeIds.length > 0 && (
              <div className="flex flex-wrap gap-1 border-t border-zinc-800 px-3 py-2">
                {attachedNodeIds.map((nid) => {
                  const target = nodes.find((n) => n.id === nid);
                  if (!target) return null;
                  return (
                    <span
                      key={nid}
                      className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-200"
                    >
                      @{target.data.label}
                      <button type="button" onClick={() => detachNodeFromAgent(nid)}>
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="border-t border-zinc-800 p-3">
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendAgent();
                    }
                  }}
                  placeholder="一句话生成分镜或 10 路批量视频..."
                  className="flex-1 resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => handleSendAgent()}
                  className="self-end rounded-lg bg-violet-600 p-2.5 text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Import from Link Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">从链接导入参考素材</h3>
              <button type="button" onClick={() => setImportOpen(false)} className="text-zinc-400 hover:text-zinc-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">输入视频/图片分享链接（请只导入您有权使用的素材）。</p>
            <input
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-violet-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
              >
                取消
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleImportUrl}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {importing ? '导入中...' : '导入到画布'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function InfiniteCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
