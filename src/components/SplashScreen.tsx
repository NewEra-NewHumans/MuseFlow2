import { Bot, Film, Layers, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useMuseStore } from '../store/useMuseStore';

interface SplashScreenProps {
  onComplete: () => void;
}

const STAGES = [
  { at: 18, label: '正在连接本地创作服务...', sub: '初始化画布存储与媒体管道' },
  { at: 46, label: '正在检测 FFmpeg 渲染引擎...', sub: '校验视频合成与尾帧提取能力' },
  { at: 78, label: '正在渲染工作区界面...', sub: '正在并行预加载组件与工作区' },
  { at: 100, label: 'MuseFlow 已就绪', sub: '即将进入无限画布创作台' },
];

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const loadCanvases = useMuseStore((s) => s.loadCanvases);
  const [progress, setProgress] = useState(8);
  const [stageIdx, setStageIdx] = useState(0);
  const [fading, setFading] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      // Stage 1: Health check
      setProgress(24);
      setStageIdx(0);
      await api.getHealth().catch(() => null);
      if (cancelled) return;

      // Stage 2: Preload canvases
      await new Promise((r) => setTimeout(r, 280));
      setProgress(52);
      setStageIdx(1);
      await loadCanvases().catch(() => null);
      if (cancelled) return;

      // Stage 3: Render workspace
      await new Promise((r) => setTimeout(r, 320));
      setProgress(82);
      setStageIdx(2);

      await new Promise((r) => setTimeout(r, 360));
      if (cancelled) return;
      setProgress(100);
      setStageIdx(3);

      await new Promise((r) => setTimeout(r, 260));
      if (cancelled) return;
      setFading(true);
      setTimeout(() => {
        if (!cancelled) onCompleteRef.current();
      }, 320);
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [loadCanvases]);

  const stage = STAGES[stageIdx] ?? STAGES[0];

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/95 backdrop-blur-xl transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Card */}
      <div className="relative w-[480px] max-w-[92vw] overflow-hidden rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-[#0d1f1d] via-[#11131a] to-[#231f12] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Ambient floating particles */}
        <span className="pointer-events-none absolute right-14 top-7 h-1 w-1 animate-pulse rounded-full bg-amber-300/70" />
        <span className="pointer-events-none absolute right-8 top-14 h-1.5 w-1.5 animate-ping rounded-full bg-amber-300/40" />
        <span className="pointer-events-none absolute right-24 top-20 h-1 w-1 animate-pulse rounded-full bg-emerald-300/60" />
        <span className="pointer-events-none absolute bottom-14 right-12 h-1 w-1 animate-pulse rounded-full bg-amber-200/50" />

        {/* Header: Icon + Brand + Version + Subtitle */}
        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-violet-400/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-zinc-900 shadow-lg shadow-violet-500/20">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-cyan-500/20 via-violet-500/20 to-amber-400/25 blur-sm" />
            <Sparkles className="relative h-8 w-8 text-cyan-300 drop-shadow-[0_0_10px_rgba(103,232,249,0.65)]" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <span className="bg-gradient-to-r from-white via-emerald-200 to-emerald-400 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
                MuseFlow
              </span>
              <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                v1.0.0
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-zinc-300/90">
              无限画布 AI 视频创作台 · 剧本 / 分镜 / 配音 / 成片全自动
            </p>
          </div>
        </div>

        {/* 3 Feature Pills */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900/70 px-3 py-1 text-[11px] text-zinc-200">
            <Layers className="h-3 w-3 text-amber-400" />
            无限画布编排
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900/70 px-3 py-1 text-[11px] text-zinc-200">
            <Bot className="h-3 w-3 text-emerald-400" />
            许愿池批量 Agent
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900/70 px-3 py-1 text-[11px] text-zinc-200">
            <Film className="h-3 w-3 text-cyan-400" />
            FFmpeg 极速合成
          </span>
        </div>

        {/* Progress Section */}
        <div className="mt-7 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-100">{stage.label}</span>
            <span className="font-bold tabular-nums text-amber-400">{progress}%</span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800/90">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-300 to-amber-400 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-0.5 text-[11px] text-zinc-400">
            <span>{stage.sub}</span>
            <span>Desktop Studio</span>
          </div>
        </div>
      </div>
    </div>
  );
}
