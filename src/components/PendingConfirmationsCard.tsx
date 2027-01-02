import { Check, Clock3, Pencil, Trash2 } from 'lucide-react';
import { getCategoryMeta } from '../constants/finance';
import type { Expense } from '../types/finance';
import { formatHkd, formatTimeAgoOrDate } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

interface PendingConfirmationsCardProps {
  items: Expense[];
  onConfirm: (id: string) => void;
  onEdit: (expense: Expense) => void;
  onDismiss: (id: string) => void;
}

export function PendingConfirmationsCard({
  items,
  onConfirm,
  onEdit,
  onDismiss,
}: PendingConfirmationsCardProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="待確認網上信用卡簽賬"
      className="rounded-3xl border border-cyan-500/30 bg-gradient-to-b from-[#121B2B] to-[#0E1420] p-4 shadow-lg"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock3 className="h-4 w-4 text-cyan-400" />
          <h2 className="text-xs font-bold tracking-wide text-white">
            待確認網上信用卡簽賬 ({items.length})
          </h2>
        </div>
        <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
          未計入總支出
        </span>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const cat = getCategoryMeta(item.category);
          return (
            <div
              key={item.id}
              className="flex items-start justify-between gap-2.5 rounded-2xl border border-white/[0.07] bg-[#0A0E16] p-3"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${cat.bgClass} ${cat.accentClass}`}
                >
                  <CategoryIcon category={item.category} className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="break-words text-sm font-semibold leading-snug text-slate-100">
                    {item.note || cat.label}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="rounded-md border border-indigo-500/30 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                      信用卡
                    </span>
                    <span>{cat.label}</span>
                    <span>·</span>
                    <span>{formatTimeAgoOrDate(item.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="tabular-nums text-sm font-bold text-cyan-300">
                  {formatHkd(item.amountHkd)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onConfirm(item.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-emerald-500 px-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-95"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    確認
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label="編輯此筆待確認簽賬"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 transition hover:bg-emerald-500/15 hover:text-emerald-300 active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(item.id)}
                    aria-label="忽略此筆待確認簽賬"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
