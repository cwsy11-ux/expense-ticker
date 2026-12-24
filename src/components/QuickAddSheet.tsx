import { RefreshCw, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  getCurrencyMeta,
  PAYMENT_METHODS,
  TRAVEL_CURRENCIES,
} from '../constants/finance';
import { convertToHkd, fetchHkdRates } from '../services/fxService';
import type {
  CategoryId,
  PaymentMethodId,
  TravelCurrency,
} from '../types/finance';
import { formatHkd } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

export interface QuickAddPayload {
  amountHkd: number;
  originalAmount?: number;
  originalCurrency?: Exclude<TravelCurrency, 'HKD'>;
  fxRateToHkd?: number;
  category: CategoryId;
  paymentMethod: PaymentMethodId;
  note: string;
  advance?: {
    personName: string;
    amountHkd: number;
  };
}

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: QuickAddPayload) => void;
}

export function QuickAddSheet({ open, onClose, onSubmit }: QuickAddSheetProps) {
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<CategoryId>('dining');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('payme');
  const [currency, setCurrency] = useState<TravelCurrency>('HKD');
  const [note, setNote] = useState('');

  // Advance split toggle
  const [includeAdvance, setIncludeAdvance] = useState(false);
  const [advancePerson, setAdvancePerson] = useState('');
  const [advanceAmountInput, setAdvanceAmountInput] = useState('');

  // FX state
  const [ratesFromHkd, setRatesFromHkd] = useState<Record<string, number> | null>(
    null
  );
  const [fxSource, setFxSource] = useState<'live' | 'cached' | 'fallback'>(
    'fallback'
  );
  const [fxLoading, setFxLoading] = useState(false);

  const isTravel = category === 'travel';

  // Fetch live FX rates whenever travel currency is activated
  useEffect(() => {
    if (!open || !isTravel) return;
    let active = true;
    setFxLoading(true);
    fetchHkdRates()
      .then((res) => {
        if (!active) return;
        setRatesFromHkd(res.ratesFromHkd);
        setFxSource(res.source);
      })
      .finally(() => {
        if (active) setFxLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, isTravel]);

  const handleCategoryChange = (next: CategoryId) => {
    setCategory(next);
    if (next !== 'travel') {
      setCurrency('HKD');
    } else if (currency === 'HKD') {
      // Automatically offer JPY as default travel currency or keep HKD selectable
      setCurrency('JPY');
    }
  };

  const refreshRates = async () => {
    setFxLoading(true);
    const res = await fetchHkdRates(true);
    setRatesFromHkd(res.ratesFromHkd);
    setFxSource(res.source);
    setFxLoading(false);
  };

  const numericAmount = Number.parseFloat(amountInput);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0;

  const fxQuote = useMemo(() => {
    if (!isTravel || currency === 'HKD') return null;
    return convertToHkd(
      validAmount ? numericAmount : 0,
      currency,
      ratesFromHkd,
      fxSource
    );
  }, [isTravel, currency, validAmount, numericAmount, ratesFromHkd, fxSource]);

  const effectiveHkdAmount = useMemo(() => {
    if (!validAmount) return 0;
    if (isTravel && currency !== 'HKD' && fxQuote) {
      return fxQuote.hkdAmount;
    }
    return Math.round(numericAmount * 100) / 100;
  }, [validAmount, isTravel, currency, fxQuote, numericAmount]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validAmount || effectiveHkdAmount <= 0) return;

    let advancePayload: QuickAddPayload['advance'];
    if (includeAdvance && advancePerson.trim()) {
      const advNum = Number.parseFloat(advanceAmountInput);
      const finalAdv =
        Number.isFinite(advNum) && advNum > 0
          ? Math.round(advNum * 100) / 100
          : effectiveHkdAmount;
      advancePayload = {
        personName: advancePerson.trim(),
        amountHkd: finalAdv,
      };
    }

    onSubmit({
      amountHkd: effectiveHkdAmount,
      originalAmount:
        isTravel && currency !== 'HKD' ? numericAmount : undefined,
      originalCurrency: isTravel && currency !== 'HKD' ? currency : undefined,
      fxRateToHkd:
        isTravel && currency !== 'HKD' && fxQuote
          ? fxQuote.rateToHkd
          : undefined,
      category,
      paymentMethod,
      note: note.trim(),
      advance: advancePayload,
    });

    // Reset sheet state
    setAmountInput('');
    setNote('');
    setIncludeAdvance(false);
    setAdvancePerson('');
    setAdvanceAmountInput('');
    setCurrency('HKD');
    setCategory('dining');
    onClose();
  };

  const fillHalfAdvance = () => {
    if (effectiveHkdAmount > 0) {
      setAdvanceAmountInput(
        String(Math.round((effectiveHkdAmount / 2) * 100) / 100)
      );
    }
  };

  const fillFullAdvance = () => {
    if (effectiveHkdAmount > 0) {
      setAdvanceAmountInput(String(effectiveHkdAmount));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="極速記帳面板"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[28px] border-t border-white/10 bg-[#0F141F] px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-20px_60px_rgba(0,0,0,0.75)]"
      >
        {/* Drag handle */}
        <div className="mb-3 flex items-center justify-between">
          <div className="w-8" />
          <div className="h-1 w-10 rounded-full bg-slate-700" />
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉面板"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount Input Row (Minimal HKD by default; Travel expands currency selector) */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#090C13] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-1 items-baseline gap-2">
                <span className="text-lg font-bold text-emerald-400">
                  {isTravel && currency !== 'HKD'
                    ? getCurrencyMeta(currency).symbol
                    : 'HK$'}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  autoFocus
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent tabular-nums text-3xl font-bold tracking-tight text-white placeholder-slate-700 outline-none"
                />
              </div>

              {/* Currency Selector ONLY appears when Category === 'travel' */}
              {isTravel && (
                <select
                  aria-label="選擇旅行幣別"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as TravelCurrency)}
                  className="rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-2 text-xs font-bold text-cyan-200 outline-none"
                >
                  <option value="HKD" className="bg-[#0F141F] text-white">
                    HKD 港幣
                  </option>
                  {TRAVEL_CURRENCIES.map((cur) => (
                    <option
                      key={cur.code}
                      value={cur.code}
                      className="bg-[#0F141F] text-white"
                    >
                      {cur.code} ({cur.label})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Live FX conversion readout for travel foreign currency */}
            {isTravel && currency !== 'HKD' && fxQuote && (
              <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-xs">
                <div className="flex items-center gap-1.5 text-cyan-300">
                  <span className="font-semibold tabular-nums">
                    ≈ {formatHkd(fxQuote.hkdAmount)}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    (1 {currency} ≈ {fxQuote.rateToHkd.toFixed(4)} HKD)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={refreshRates}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${fxLoading ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {fxSource === 'live'
                      ? '即時匯率'
                      : fxSource === 'cached'
                        ? '快取匯率'
                        : '離線參考'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 6 Category Quick-Select Chips */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              分類快選
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`flex h-11 items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition active:scale-95 ${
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

          {/* 4 Payment Method Quick-Select Chips */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              支付方式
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

          {/* Optional Note / Merchant */}
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="商戶 / 備註（選填，例如：譚仔、Donki、拉麵）"
            className="w-full rounded-xl border border-white/[0.08] bg-[#090C13] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-400/50"
          />

          {/* Include Advance Toggle Switch */}
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-amber-400" />
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    包含幫人墊支
                  </div>
                  <div className="text-[11px] text-slate-500">
                    同時寫入上方「墊支待收款」清單
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeAdvance}
                onClick={() => setIncludeAdvance((v) => !v)}
                className={`relative h-6 w-11 rounded-full transition-colors ${
                  includeAdvance ? 'bg-amber-400' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    includeAdvance ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {includeAdvance && (
              <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required={includeAdvance}
                    value={advancePerson}
                    onChange={(e) => setAdvancePerson(e.target.value)}
                    placeholder="對方名字（如 Wing）"
                    className="rounded-xl border border-amber-400/30 bg-[#090C13] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
                  />
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      HK$
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={advanceAmountInput}
                      onChange={(e) => setAdvanceAmountInput(e.target.value)}
                      placeholder={
                        effectiveHkdAmount > 0
                          ? String(effectiveHkdAmount)
                          : '墊支金額'
                      }
                      className="w-full rounded-xl border border-amber-400/30 bg-[#090C13] py-2 pl-10 pr-2.5 text-sm font-semibold text-amber-300 tabular-nums placeholder-slate-500 outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-slate-500">快填墊支額：</span>
                  <button
                    type="button"
                    onClick={fillHalfAdvance}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-slate-300 hover:bg-white/[0.08]"
                  >
                    AA 半額
                  </button>
                  <button
                    type="button"
                    onClick={fillFullAdvance}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-slate-300 hover:bg-white/[0.08]"
                  >
                    全額代付
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary Thumb CTA */}
          <button
            type="submit"
            disabled={!validAmount}
            className="h-12 w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-sm font-bold text-slate-950 shadow-[0_10px_30px_rgba(52,211,153,0.3)] transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            確認記帳{' '}
            {validAmount ? `(${formatHkd(effectiveHkdAmount)})` : ''}
          </button>
        </form>
      </div>
    </div>
  );
}
