import { Bot, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  getCategoryMeta,
  getCurrencyMeta,
  getPaymentMeta,
} from '../constants/finance';
import type { Expense } from '../types/finance';
import { formatHkd, formatTimeAgoOrDate } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

interface ExpenseListProps {
  expenses: Expense[];
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  title?: string;
  limit?: number;
  onSeeAll?: () => void;
}

export function ExpenseList({
  expenses,
  onEditExpense,
  onDeleteExpense,
  title = '最近支出紀錄',
  limit,
  onSeeAll,
}: ExpenseListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sorted = [...expenses].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const visible = typeof limit === 'number' ? sorted.slice(0, limit) : sorted;

  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
          {title} ({expenses.length})
        </h2>
        {onSeeAll && expenses.length > (limit ?? 0) && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            查看全部 →
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.08] bg-[#0D111A] py-8 text-center text-xs text-slate-500">
          尚未有支出紀錄，點擊下方「+ 記一筆」開始！
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((expense) => {
            const cat = getCategoryMeta(expense.category);
            const pay = getPaymentMeta(expense.paymentMethod);
            const fxMeta = expense.originalCurrency
              ? getCurrencyMeta(expense.originalCurrency)
              : null;
            const isExpanded = expandedId === expense.id;
            const displayNote = expense.note || cat.label;

            return (
              <div
                key={expense.id}
                onClick={() =>
                  setExpandedId((prev) =>
                    prev === expense.id ? null : expense.id
                  )
                }
                className="group cursor-pointer rounded-2xl border border-white/[0.06] bg-[#101520] px-3.5 py-3 transition hover:border-white/[0.12]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${cat.bgClass} ${cat.accentClass}`}
                    >
                      <CategoryIcon
                        category={expense.category}
                        className="h-4.5 w-4.5"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words text-sm font-semibold leading-snug text-slate-100">
                          {displayNote}
                        </span>
                        {expense.source === 'webhook' && (
                          <span
                            title="由通知 Webhook 自動記帳"
                            className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300"
                          >
                            <Bot className="h-2.5 w-2.5" />
                            自動
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${pay.badgeClass}`}
                        >
                          {pay.label}
                        </span>
                        <span>{cat.label}</span>
                        <span>·</span>
                        <span>{formatTimeAgoOrDate(expense.createdAt)}</span>
                        {fxMeta && expense.originalAmount != null && (
                          <span className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 tabular-nums">
                            {fxMeta.symbol}
                            {expense.originalAmount.toLocaleString()} {fxMeta.code}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 pt-0.5">
                    <div className="text-right">
                      <div className="tabular-nums text-sm font-bold text-slate-100">
                        -{formatHkd(expense.amountHkd)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditExpense(expense);
                      }}
                      aria-label="編輯支出"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-emerald-500/10 hover:text-emerald-400"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteExpense(expense.id);
                      }}
                      aria-label="刪除支出"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2 text-[11px] text-slate-400">
                    <div className="break-words text-slate-300">
                      完整備註：{displayNote}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-500">
                      <span>
                        時間：{new Date(expense.createdAt).toLocaleString('zh-HK')}
                      </span>
                      <span>
                        來源：{expense.source === 'webhook' ? '自動化通知' : '手動記帳'}
                      </span>
                      {fxMeta && expense.fxRateToHkd != null && (
                        <span>
                          匯率：1 {fxMeta.code} ≈ {expense.fxRateToHkd.toFixed(4)} HKD
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
