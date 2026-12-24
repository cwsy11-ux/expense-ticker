import {
  CheckCircle2,
  History,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { Advance } from '../types/finance';
import { formatHkd } from '../utils/formatters';

interface AdvanceWidgetProps {
  advances: Advance[];
  onAddAdvance: (input: {
    personName: string;
    amountHkd: number;
    reason: string;
    date: string;
  }) => void;
  onSettleAdvance: (id: string) => void;
  onReopenAdvance: (id: string) => void;
  onDeleteAdvance: (id: string) => void;
}

export function AdvanceWidget({
  advances,
  onAddAdvance,
  onSettleAdvance,
  onReopenAdvance,
  onDeleteAdvance,
}: AdvanceWidgetProps) {
  const [viewMode, setViewMode] = useState<'pending' | 'settled'>('pending');
  const [showAddForm, setShowAddForm] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const pendingItems = advances.filter((a) => a.status === 'pending');
  const settledItems = advances.filter((a) => a.status === 'settled');

  const totalPendingHkd = pendingItems.reduce((sum, a) => sum + a.amountHkd, 0);
  const animPending = useAnimatedNumber(totalPendingHkd);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount);
    if (!personName.trim() || !Number.isFinite(num) || num <= 0) return;

    onAddAdvance({
      personName: personName.trim(),
      amountHkd: Math.round(num * 100) / 100,
      reason: reason.trim() || '墊支款項',
      date: date || new Date().toISOString().slice(0, 10),
    });

    setPersonName('');
    setAmount('');
    setReason('');
    setDate(new Date().toISOString().slice(0, 10));
    setShowAddForm(false);
    setViewMode('pending');
  };

  const handleSettleClick = (id: string) => {
    setSettlingId(id);
    window.setTimeout(() => {
      onSettleAdvance(id);
      setSettlingId(null);
    }, 260);
  };

  return (
    <section
      aria-label="墊支與待收款"
      className="rounded-3xl border border-white/[0.08] bg-[#101520] p-4 shadow-lg"
    >
      {/* Card Header: Total Owed + Actions */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <UserCheck className="h-3.5 w-3.5 text-amber-400" />
            <span>墊支 / 待收款</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold tracking-tight text-amber-300">
              {formatHkd(animPending)}
            </span>
            <span className="text-[11px] text-slate-500">總數</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 text-xs font-semibold text-amber-300 transition hover:bg-amber-400/20 active:scale-95"
        >
          {showAddForm ? (
            <>
              <X className="h-3.5 w-3.5" />
              收起
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              新增墊支
            </>
          )}
        </button>
      </div>

      {/* Inline Manual Add Advance Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="mt-3 space-y-2.5 rounded-2xl border border-amber-500/20 bg-[#0A0E16] p-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="對象名稱（如 Wing）"
              className="rounded-xl border border-white/10 bg-[#121826] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400/60"
            />
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                HK$
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="金額"
                className="w-full rounded-xl border border-white/10 bg-[#121826] py-2 pl-10 pr-2.5 text-sm font-semibold text-white tabular-nums placeholder-slate-500 outline-none focus:border-amber-400/60"
              />
            </div>
          </div>
          <div className="grid grid-cols-5 gap-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="事由（例如：食飯AA）"
              className="col-span-3 rounded-xl border border-white/10 bg-[#121826] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400/60"
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="col-span-2 rounded-xl border border-white/10 bg-[#121826] px-2 py-2 text-xs text-slate-200 outline-none focus:border-amber-400/60"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300 active:scale-[0.98]"
          >
            加入待收款清單
          </button>
        </form>
      )}

      {/* Segmented Switch: Pending vs History */}
      <div className="mt-3 flex rounded-xl bg-[#090C12] p-1">
        <button
          type="button"
          onClick={() => setViewMode('pending')}
          className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
            viewMode === 'pending'
              ? 'bg-[#192233] text-white shadow'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          待收款 ({pendingItems.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('settled')}
          className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
            viewMode === 'settled'
              ? 'bg-[#192233] text-white shadow'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="h-3 w-3" />
          歷史已收款 ({settledItems.length})
        </button>
      </div>

      {/* List */}
      <div className="mt-3 space-y-2">
        {viewMode === 'pending' ? (
          pendingItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.08] py-5 text-center text-xs text-slate-500">
              目前沒有待收墊支，全部清數！
            </div>
          ) : (
            pendingItems.map((item) => {
              const isSettling = settlingId === item.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 transition-all duration-200 ${
                    isSettling ? 'scale-[0.98] opacity-40' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-xs font-bold text-amber-300">
                      {item.personName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-semibold text-slate-100 ${
                            isSettling ? 'line-through' : ''
                          }`}
                        >
                          {item.personName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {item.date.slice(5)}
                        </span>
                      </div>
                      <p
                        className={`truncate text-xs text-slate-400 ${
                          isSettling ? 'line-through' : ''
                        }`}
                      >
                        {item.reason}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`tabular-nums text-sm font-bold text-amber-300 ${
                        isSettling ? 'line-through' : ''
                      }`}
                    >
                      {formatHkd(item.amountHkd)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSettleClick(item.id)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 active:scale-95"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      已收款
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : settledItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.08] py-5 text-center text-xs text-slate-500">
            暫時未有歷史已收款紀錄
          </div>
        ) : (
          settledItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.05] bg-white/[0.015] px-3 py-2.5 opacity-80"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-slate-400 line-through">
                    {item.personName}
                  </span>
                  <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    {item.settledBy === 'webhook' ? 'PayMe 自動核銷' : '已收款'}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500 line-through">
                  {item.reason} · {item.date.slice(5)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="tabular-nums text-xs font-semibold text-slate-400 line-through">
                  {formatHkd(item.amountHkd)}
                </span>
                <button
                  type="button"
                  onClick={() => onReopenAdvance(item.id)}
                  title="還原至待收款"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAdvance(item.id)}
                  title="刪除紀錄"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
