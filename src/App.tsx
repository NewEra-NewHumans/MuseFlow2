import {
  Cpu,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Mic,
  Settings,
  Share2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { SplashScreen } from './components/SplashScreen';
import {
  ImageStudioView,
  PoolView,
  PromptsView,
  PublisherView,
  SettingsView,
  VoiceView,
  WorkbenchView,
} from './components/Panels';
import { useMuseStore, type NavTab } from './store/useMuseStore';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
  { id: 'workbench', label: '工作台', icon: Home },
  { id: 'canvas', label: '无限画布', icon: LayoutGrid },
  { id: 'image-studio', label: '生图工作台', icon: ImageIcon },
  { id: 'pool', label: '生成池', icon: Cpu },
  { id: 'prompts', label: '提示词库', icon: Wand2 },
  { id: 'voice', label: '配音转写', icon: Mic },
  { id: 'publisher', label: '发布中心', icon: Share2 },
  { id: 'settings', label: '设置', icon: Settings },
];

export function App() {
  const { activeTab, setActiveTab, loadCanvases, toast } = useMuseStore();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    loadCanvases().catch(() => {});
  }, [loadCanvases]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-950 text-zinc-100">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      {/* Left Sidebar */}
      <aside className="flex w-16 flex-col items-center border-r border-zinc-800 bg-zinc-950 py-4 sm:w-48 sm:items-stretch sm:px-3">
        <div className="mb-6 flex items-center justify-center gap-2.5 px-2 sm:justify-start">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-violet-500/20">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="hidden sm:block">
            <div className="text-sm font-bold tracking-wide text-zinc-100">MuseFlow</div>
            <div className="text-[10px] text-zinc-500">无限画布创作台</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition sm:justify-start ${
                  active
                    ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-zinc-800 pt-3 text-[11px] text-zinc-500 sm:block">
          MuseFlow v1.0.0 · 本地运行
        </div>
      </aside>

      {/* Main Content */}
      <main className="relative flex-1 overflow-hidden">
        {activeTab === 'workbench' && <WorkbenchView />}
        {activeTab === 'canvas' && <InfiniteCanvas />}
        {activeTab === 'image-studio' && <ImageStudioView />}
        {activeTab === 'pool' && <PoolView />}
        {activeTab === 'prompts' && <PromptsView />}
        {activeTab === 'voice' && <VoiceView />}
        {activeTab === 'publisher' && <PublisherView />}
        {activeTab === 'settings' && <SettingsView />}

        {toast && (
          <div className="pointer-events-none fixed bottom-5 right-5 z-50 rounded-xl border border-violet-500/40 bg-zinc-900/95 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur">
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
