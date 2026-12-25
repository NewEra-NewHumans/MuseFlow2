import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Box,
  Clapperboard,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquarePlus,
  Mic,
  Play,
  RefreshCw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ChangeEvent } from 'react';
import { api } from '../api';
import { useMuseStore } from '../store/useMuseStore';
import type { MuseNodeData, NodeKind } from '../types';

const NODE_META: Record<NodeKind, { title: string; badgeClass: string; borderClass: string }> = {
  script: {
    title: '剧本',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    borderClass: 'border-amber-500/40',
  },
  storyboard: {
    title: '分镜',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    borderClass: 'border-orange-500/40',
  },
  prompt: {
    title: '提示词',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
    borderClass: 'border-sky-500/40',
  },
  image: {
    title: '图片',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    borderClass: 'border-emerald-500/40',
  },
  video: {
    title: '视频',
    badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
    borderClass: 'border-violet-500/40',
  },
  audio: {
    title: '配音',
    badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
    borderClass: 'border-pink-500/40',
  },
  config: {
    title: '生成配置',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    borderClass: 'border-cyan-500/40',
  },
  group: {
    title: '组',
    badgeClass: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30',
    borderClass: 'border-zinc-500/50 border-dashed',
  },
  merge: {
    title: '合成',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
    borderClass: 'border-fuchsia-500/50',
  },
};

function NodeIcon({ kind }: { kind: NodeKind }) {
  switch (kind) {
    case 'script':
      return <FileText className="h-3.5 w-3.5" />;
    case 'storyboard':
      return <Clapperboard className="h-3.5 w-3.5" />;
    case 'prompt':
      return <Sparkles className="h-3.5 w-3.5" />;
    case 'image':
      return <ImageIcon className="h-3.5 w-3.5" />;
    case 'video':
      return <Film className="h-3.5 w-3.5" />;
    case 'audio':
      return <Mic className="h-3.5 w-3.5" />;
    case 'config':
      return <Sliders className="h-3.5 w-3.5" />;
    case 'group':
      return <Box className="h-3.5 w-3.5" />;
    case 'merge':
      return <Layers className="h-3.5 w-3.5" />;
  }
}

export function CanvasNode({ id, data }: NodeProps) {
  const nodeData = data as MuseNodeData;
  const meta = NODE_META[nodeData.nodeType] ?? NODE_META.prompt;
  const {
    updateNodeData,
    deleteNode,
    runNodeGeneration,
    stopNodeGeneration,
    refreshNodeTaskStatus,
    runMergeNode,
    continueTailFrame,
    attachNodeToAgent,
    showToast,
  } = useMuseStore();

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.uploadMedia(file);
      updateNodeData(id, { mediaUrl: res.url, status: 'done' });
      showToast(`已上传 ${file.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '上传失败');
    }
  };

  return (
    <div
      className={`w-[300px] rounded-xl border bg-zinc-900/95 shadow-xl backdrop-blur-md transition-colors ${meta.borderClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-3 !w-3 !border-2 !border-zinc-950 !bg-violet-400"
      />

      {/* Header + Context Actions */}
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
          >
            <NodeIcon kind={nodeData.nodeType} />
            {meta.title}
          </span>
          <input
            value={nodeData.label}
            onChange={(e) => updateNodeData(id, { label: e.target.value })}
            className="nodrag w-full truncate bg-transparent text-xs font-semibold text-zinc-100 outline-none"
          />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => attachNodeToAgent(id)}
            className="nodrag rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-violet-400"
            title="加入许愿池对话"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </button>
          {(nodeData.nodeType === 'video' || nodeData.nodeType === 'image') && nodeData.taskId && (
            <button
              type="button"
              onClick={() => refreshNodeTaskStatus(id)}
              className="nodrag rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-sky-400"
              title="获取任务状态"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => deleteNode(id)}
            className="nodrag rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
            title="删除节点"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-2.5 p-3 text-xs">
        {(nodeData.nodeType === 'script' || nodeData.nodeType === 'storyboard' || nodeData.nodeType === 'group') && (
          <textarea
            rows={nodeData.nodeType === 'group' ? 2 : 4}
            value={nodeData.content ?? ''}
            onChange={(e) => updateNodeData(id, { content: e.target.value })}
            placeholder={nodeData.nodeType === 'group' ? '分组说明或公共备注...' : '输入剧本、分镜拆解或旁白内容...'}
            className="nodrag w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950/80 p-2 text-xs text-zinc-200 outline-none focus:border-violet-500"
          />
        )}

        {(nodeData.nodeType === 'prompt' || nodeData.nodeType === 'image' || nodeData.nodeType === 'video') && (
          <textarea
            rows={3}
            value={nodeData.prompt ?? ''}
            onChange={(e) => updateNodeData(id, { prompt: e.target.value })}
            placeholder="输入画面提示词（支持中英文）..."
            className="nodrag w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950/80 p-2 text-xs text-zinc-200 outline-none focus:border-violet-500"
          />
        )}

        {(nodeData.nodeType === 'image' ||
          nodeData.nodeType === 'video' ||
          nodeData.nodeType === 'config' ||
          nodeData.nodeType === 'merge') && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={nodeData.aspectRatio ?? '16:9'}
              onChange={(e) => updateNodeData(id, { aspectRatio: e.target.value })}
              className="nodrag rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-300 outline-none"
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="3:4">3:4</option>
              <option value="4:3">4:3</option>
              <option value="1:1">1:1</option>
              <option value="21:9">21:9</option>
              <option value="auto">自动</option>
            </select>

            {(nodeData.nodeType === 'video' || nodeData.nodeType === 'config' || nodeData.nodeType === 'merge') && (
              <select
                value={nodeData.resolution ?? '720p'}
                onChange={(e) => updateNodeData(id, { resolution: e.target.value as '480p' | '720p' | '1080p' })}
                className="nodrag rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-300 outline-none"
              >
                <option value="480p">480p</option>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
            )}

            {(nodeData.nodeType === 'video' || nodeData.nodeType === 'config') && (
              <>
                <select
                  value={nodeData.generationMode ?? 'first-last-frame'}
                  onChange={(e) =>
                    updateNodeData(id, {
                      generationMode: e.target.value as 'first-last-frame' | 'omni-reference',
                    })
                  }
                  className="nodrag rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-300 outline-none"
                >
                  <option value="first-last-frame">首尾帧模式</option>
                  <option value="omni-reference">全能参考</option>
                </select>
                <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                  <input
                    type="number"
                    min={4}
                    max={30}
                    value={nodeData.duration ?? 5}
                    onChange={(e) => updateNodeData(id, { duration: Number(e.target.value) })}
                    className="nodrag w-11 rounded-md border border-zinc-800 bg-zinc-950 px-1 py-0.5 text-center text-zinc-200 outline-none"
                  />
                  <span>s</span>
                </div>
              </>
            )}

            {nodeData.nodeType === 'image' && (
              <select
                value={nodeData.imageCount ?? 1}
                onChange={(e) => updateNodeData(id, { imageCount: Number(e.target.value) })}
                className="nodrag rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-300 outline-none"
              >
                <option value={1}>1张</option>
                <option value={2}>2张</option>
                <option value={4}>4张</option>
              </select>
            )}
          </div>
        )}

        {nodeData.nodeType === 'video' && nodeData.mediaUrl && (
          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1 text-[11px] text-zinc-400">
            <Scissors className="h-3 w-3 text-violet-400" />
            <span>裁切(s):</span>
            <input
              type="number"
              min={0}
              step={0.5}
              placeholder="起"
              value={nodeData.trimStart ?? ''}
              onChange={(e) =>
                updateNodeData(id, { trimStart: e.target.value ? Number(e.target.value) : undefined })
              }
              className="nodrag w-11 rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 text-center text-zinc-200"
            />
            <span>-</span>
            <input
              type="number"
              min={0}
              step={0.5}
              placeholder="止"
              value={nodeData.trimEnd ?? ''}
              onChange={(e) =>
                updateNodeData(id, { trimEnd: e.target.value ? Number(e.target.value) : undefined })
              }
              className="nodrag w-11 rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 text-center text-zinc-200"
            />
          </div>
        )}

        {/* Media Preview */}
        {nodeData.mediaUrl && nodeData.nodeType === 'image' && (
          <img
            src={nodeData.mediaUrl}
            alt={nodeData.label}
            className="h-32 w-full rounded-lg border border-zinc-800 object-cover"
          />
        )}

        {nodeData.mediaUrl && (nodeData.nodeType === 'video' || nodeData.nodeType === 'merge') && (
          <video
            src={nodeData.mediaUrl}
            controls
            className="nodrag h-36 w-full rounded-lg border border-zinc-800 bg-black object-contain"
          />
        )}

        {nodeData.mediaUrl && nodeData.nodeType === 'audio' && (
          <audio src={nodeData.mediaUrl} controls className="nodrag w-full" />
        )}

        {nodeData.error && (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300">
            {nodeData.error}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(nodeData.nodeType === 'image' || nodeData.nodeType === 'video') && (
            <>
              <button
                type="button"
                disabled={nodeData.status === 'running'}
                onClick={() => runNodeGeneration(id)}
                className="nodrag inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {nodeData.status === 'running' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {nodeData.status === 'running'
                  ? '生成中...'
                  : nodeData.mediaUrl
                    ? '重新生成'
                    : nodeData.nodeType === 'image'
                      ? '生成图片'
                      : '生成视频'}
              </button>
              {nodeData.status === 'running' && (
                <button
                  type="button"
                  onClick={() => stopNodeGeneration(id)}
                  className="nodrag inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20"
                >
                  <Square className="h-3 w-3" />
                  停止
                </button>
              )}
            </>
          )}

          {nodeData.nodeType === 'merge' && (
            <button
              type="button"
              disabled={nodeData.status === 'running'}
              onClick={() => runMergeNode(id)}
              className="nodrag inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-fuchsia-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-fuchsia-500 disabled:opacity-50"
            >
              {nodeData.status === 'running' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              {nodeData.status === 'running' ? '合成中...' : '导出成片'}
            </button>
          )}

          {nodeData.nodeType === 'video' && nodeData.mediaUrl && (
            <button
              type="button"
              onClick={() => continueTailFrame(id)}
              className="nodrag inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
              title="提取尾帧并续接下一段视频"
            >
              <Sparkles className="h-3 w-3 text-amber-400" />
              尾帧续接
            </button>
          )}

          {(nodeData.nodeType === 'image' || nodeData.nodeType === 'video' || nodeData.nodeType === 'audio') && (
            <label className="nodrag inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700">
              <Upload className="h-3 w-3" />
              上传
              <input type="file" className="hidden" onChange={handleUpload} />
            </label>
          )}

          {nodeData.mediaUrl && (
            <a
              href={nodeData.mediaUrl}
              download
              className="nodrag inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
              title="下载素材"
            >
              <Download className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-3 !w-3 !border-2 !border-zinc-950 !bg-violet-400"
      />
    </div>
  );
}
