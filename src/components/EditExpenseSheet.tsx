import { Calendar, Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORIES, PAYMENT_METHODS } from '../constants/finance';
import type { CategoryId, Expense, PaymentMethodId } from '../types/finance';
import { CategoryIcon } from './CategoryIcon';

interface EditExpenseSheetProps {
  expense: Expense | null;
  onClose: () => void;
  onSave: (updated: Expense) => void;
}

function toLocalDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function mergeDateIntoIso(originalIso: string, dateStr: string): string {
  const orig = new Date(originalIso);
  const [y, m, d] = dateStr.split('-').map((v) => Number.parseInt(v, 10));
  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    Number.isNaN(orig.getTime())
  ) {
    return originalIso;
  }
  const next = new Date(orig);
  next.setFullYear(y, m - 1, d);
  return next.toISOString();
}

export function EditExpenseSheet({
  expense,
  onClose,
  onSave,
}: EditExpenseSheetProps) {
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<CategoryId>('dining');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodId>('credit_card');
  const [dateInput, setDateInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!expense) return;
    setAmountInput(String(expense.amountHkd));
    setNote(expense.note);
    setCategory(expense.category);
    setPaymentMethod(expense.paymentMethod);
    setDateInput(toLocalDateInput(expense.createdAt));
    setErrorMsg(null);
  }, [expense]);

  if (!expense) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number.parseFloat(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('請輸入大於 0 的有效金額');
      return;
    }

    const updated: Expense = {
      ...expense,
      amountHkd: Math.round(parsedAmount * 100) / 100,
      note: note.trim(),
      category,
      paymentMethod,
      createdAt: dateInput
        ? mergeDateIntoIso(expense.createdAt, dateInput)
        : expense.createdAt,
    };

    onSave(updated);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="編輯支出紀錄"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[28px] border-t border-white/10 bg-[#0F141F] px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-20px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">編輯支出紀錄</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉編輯面板"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#090C13] p-3.5">
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              金額 (HKD)
            </label>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-emerald-400">HK$</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full bg-transparent tabular-nums text-2xl font-bold tracking-tight text-white placeholder-slate-700 outline-none"
                placeholder="0.00"
              />
            </div>
            {errorMsg && (
              <p className="mt-1.5 text-xs font-medium text-rose-400">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Merchant / Note */}
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              商戶名稱 / 備註
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：Starbucks、譚仔、HKTVmall"
              className="w-full rounded-xl border border-white/[0.08] bg-[#090C13] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400/50"
            />
          </div>

          {/* Category */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              分類
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-95 ${
                      selected
                        ? `${cat.bgClass} ${cat.accentClass} shadow-sm`
                        : 'border-white/[0.07] bg-white/[0.025] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <CategoryIcon category={cat.id} className="h-3.5 w-3.5" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              付款方式
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const selected = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`h-10 rounded-xl border text-xs font-semibold transition active:scale-95 ${
                      selected
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/[0.07] bg-white/[0.025] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    {pm.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              日期
            </label>
            <input
              type="date"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#090C13] px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-400/50"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-2xl border border-white/10 bg-white/[0.04] text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] active:scale-[0.98]"
            >
              取消
            </button>
            <button
              type="submit"
              className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-sm font-bold text-slate-950 shadow-[0_10px_30px_rgba(52,211,153,0.3)] transition hover:brightness-105 active:scale-[0.98]"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              儲存變更
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
