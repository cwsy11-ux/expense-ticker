import { Check, Pencil, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { formatHkd } from '../utils/formatters';

interface TickerBoardProps {
  todaySpendHkd: number;
  monthSpendHkd: number;
  monthlyBudgetHkd: number;
  onUpdateBudget: (nextBudget: number) => void;
}

export function TickerBoard({
  todaySpendHkd,
  monthSpendHkd,
  monthlyBudgetHkd,
  onUpdateBudget,
}: TickerBoardProps) {
  const remainingHkd = monthlyBudgetHkd - monthSpendHkd;

  const animToday = useAnimatedNumber(todaySpendHkd);
  const animMonth = useAnimatedNumber(monthSpendHkd);
  const animRemaining = useAnimatedNumber(remainingHkd);

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudgetHkd));

  const usageRatio =
    monthlyBudgetHkd > 0
      ? Math.min(Math.max(monthSpendHkd / monthlyBudgetHkd, 0), 1)
      : 1;
  const isLow = remainingHkd < monthlyBudgetHkd * 0.2;
  const isOver = remainingHkd < 0;

  const startEdit = () => {
    setBudgetDraft(String(monthlyBudgetHkd));
    setEditingBudget(true);
  };

  const commitEdit = () => {
    const parsed = Number.parseFloat(budgetDraft);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onUpdateBudget(Math.round(parsed * 100) / 100);
    }
    setEditingBudget(false);
  };

  return (
    <section
      aria-label="即時支出看板"
      className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-b from-[#131926] to-[#0D111A] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
    >
      {/* Subtle financial grid accent */}
      <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* Top status bar */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Expense Ticker · HKD
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-400">
          <TrendingUp className="h-3 w-3 text-emerald-400" />
          本月實時
        </span>
      </div>

      {/* Hero: Today & Month Spend (Enlarged) */}
      <div className="mb-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
          <div className="text-xs font-medium text-slate-400">今日支出</div>
          <div className="mt-1.5 tabular-nums text-[26px] font-bold leading-none tracking-tight text-white">
            {formatHkd(animToday)}
          </div>
        </div>
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
          <div className="text-xs font-medium text-slate-400">本月總支出</div>
          <div className="mt-1.5 tabular-nums text-[26px] font-bold leading-none tracking-tight text-white">
            {formatHkd(animMonth)}
          </div>
        </div>
      </div>

      {/* Compact Remaining Monthly Budget Row (Clickable to edit) */}
      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
        {editingBudget ? (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                HK$
              </span>
              <input
                type="number"
                inputMode="decimal"
                autoFocus
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit();
                  if (e.key === 'Escape') setEditingBudget(false);
                }}
                className="w-full rounded-xl border border-emerald-500/40 bg-[#090C12] py-1.5 pl-10 pr-2.5 text-sm font-bold text-white tabular-nums outline-none focus:border-emerald-400"
                placeholder="10000"
              />
            </div>
            <button
              type="button"
              onClick={commitEdit}
              aria-label="儲存預算"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition active:scale-95"
            >
              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
            <button
              type="button"
              onClick={() => setEditingBudget(false)}
              aria-label="取消"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={startEdit}
                title="點擊直接修改本月預算"
                className="flex items-baseline gap-2 text-left focus:outline-none"
              >
                <span className="text-[11px] font-medium text-slate-400">
                  本月剩餘預算
                </span>
                <span
                  className={`tabular-nums text-sm font-bold transition-colors ${
                    isOver
                      ? 'text-rose-400'
                      : isLow
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {formatHkd(animRemaining)}
                </span>
              </button>

              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] text-slate-400 transition hover:bg-white/[0.1] hover:text-slate-200 active:scale-95"
              >
                <span>總預算 {formatHkd(monthlyBudgetHkd, false)}</span>
                <Pencil className="h-2.5 w-2.5" />
              </button>
            </div>

            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isOver
                    ? 'bg-rose-500'
                    : isLow
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                }`}
                style={{ width: `${Math.round(usageRatio * 100)}%` }}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
