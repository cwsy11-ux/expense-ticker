import { LayoutDashboard, ListOrdered, Plus, Settings2 } from 'lucide-react';

export type AppTab = 'home' | 'history' | 'settings';

interface BottomDockProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenQuickAdd: () => void;
}

export function BottomDock({
  activeTab,
  onTabChange,
  onOpenQuickAdd,
}: BottomDockProps) {
  return (
    <nav
      aria-label="底部單手操作列"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2"
    >
      <div className="flex items-center justify-between gap-2 rounded-[26px] border border-white/[0.1] bg-[#0E131D]/92 p-1.5 shadow-[0_-10px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <button
          type="button"
          onClick={() => onTabChange('home')}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${
            activeTab === 'home'
              ? 'bg-white/[0.08] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>總覽</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('history')}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${
            activeTab === 'history'
              ? 'bg-white/[0.08] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ListOrdered className="h-4 w-4" />
          <span>明細</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('settings')}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${
            activeTab === 'settings'
              ? 'bg-white/[0.08] text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Settings2 className="h-4 w-4" />
          <span>自動/設定</span>
        </button>

        {/* Big Thumb-Friendly "+ 記一筆" CTA */}
        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 text-sm font-extrabold text-slate-950 shadow-[0_8px_24px_rgba(52,211,153,0.35)] transition hover:brightness-105 active:scale-95"
        >
          <Plus className="h-4.5 w-4.5 stroke-[2.75]" />
          <span>記一筆</span>
        </button>
      </div>
    </nav>
  );
}
