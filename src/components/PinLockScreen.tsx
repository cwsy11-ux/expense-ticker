import { Delete, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { hashPin } from '../utils/pinAuth';

interface PinLockScreenProps {
  existingPinHash: string | null;
  mode?: 'unlock' | 'change';
  onUnlock: (pinHash: string) => void;
  onCancelChange?: () => void;
}

export function PinLockScreen({
  existingPinHash,
  mode = 'unlock',
  onUnlock,
  onCancelChange,
}: PinLockScreenProps) {
  const isSetupFlow = mode === 'change' || !existingPinHash;

  const [step, setStep] = useState<'enter' | 'setup' | 'confirm'>(
    isSetupFlow ? 'setup' : 'enter'
  );
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    setStep(mode === 'change' || !existingPinHash ? 'setup' : 'enter');
    setDigits('');
    setFirstPin('');
    setErrorMsg(null);
  }, [existingPinHash, mode]);

  const triggerError = useCallback((msg: string) => {
    setErrorMsg(msg);
    setShake(true);
    setDigits('');
    window.setTimeout(() => setShake(false), 380);
  }, []);

  const handleCompleteFourDigits = useCallback(
    async (code: string) => {
      if (step === 'enter' && existingPinHash) {
        const candidateHash = await hashPin(code);
        if (candidateHash === existingPinHash) {
          setErrorMsg(null);
          onUnlock(candidateHash);
        } else {
          triggerError('PIN 碼不正確，請再試一次');
        }
        return;
      }

      if (step === 'setup') {
        setFirstPin(code);
        setDigits('');
        setErrorMsg(null);
        setStep('confirm');
        return;
      }

      if (step === 'confirm') {
        if (code !== firstPin) {
          setStep('setup');
          setFirstPin('');
          triggerError('兩次輸入的 PIN 碼不一致，請重新設定');
          return;
        }
        const newHash = await hashPin(code);
        setErrorMsg(null);
        onUnlock(newHash);
      }
    },
    [existingPinHash, firstPin, onUnlock, step, triggerError]
  );

  const appendDigit = useCallback(
    (d: string) => {
      if (digits.length >= 4) return;
      const next = digits + d;
      setDigits(next);
      setErrorMsg(null);
      if (next.length === 4) {
        void handleCompleteFourDigits(next);
      }
    },
    [digits, handleCompleteFourDigits]
  );

  const backspace = useCallback(() => {
    setDigits((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  }, []);

  // Support keyboard digits when testing on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, backspace]);

  const title =
    step === 'enter'
      ? '輸入 4 位數 PIN 碼解鎖'
      : step === 'setup'
        ? mode === 'change'
          ? '設定新的 4 位數 PIN 碼'
          : '首次使用：設定 4 位數 PIN 碼'
        : '請再次輸入以確認 PIN 碼';

  const subtitle =
    step === 'enter'
      ? '確保只有你能查看支出紀錄與墊支明細'
      : step === 'setup'
        ? '此 PIN 碼會用於保護你的個人財務帳目'
        : '請輸入與剛才相同的 4 位數字';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070B]">
      <div className="relative flex h-dvh w-full max-w-[430px] flex-col justify-between border-x border-white/[0.05] bg-gradient-to-b from-[#0C111C] via-[#090B10] to-[#06080D] px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(3rem+env(safe-area-inset-top))]">
        {/* Glow */}
        <div className="pointer-events-none absolute left-1/2 top-16 h-48 w-48 -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />

        {/* Header */}
        <div className="relative flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-400 shadow-[0_0_30px_rgba(52,211,153,0.18)]">
            {step === 'enter' ? (
              <Lock className="h-6 w-6" />
            ) : step === 'setup' ? (
              <KeyRound className="h-6 w-6" />
            ) : (
              <ShieldCheck className="h-6 w-6" />
            )}
          </div>

          <div className="text-xs font-bold tracking-widest text-emerald-400 uppercase">
            Expense Ticker · 安全鎖定
          </div>
          <h1 className="mt-2 text-xl font-bold text-white">{title}</h1>
          <p className="mt-1 text-xs text-slate-400">{subtitle}</p>

          {/* 4 PIN dots */}
          <div
            className={`mt-8 flex items-center gap-4 ${
              shake ? 'animate-[shake_0.35s_ease-in-out]' : ''
            }`}
          >
            {[0, 1, 2, 3].map((idx) => {
              const filled = idx < digits.length;
              return (
                <div
                  key={idx}
                  className={`h-4 w-4 rounded-full border transition-all duration-150 ${
                    filled
                      ? 'scale-110 border-emerald-400 bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.6)]'
                      : 'border-slate-600 bg-white/[0.03]'
                  }`}
                />
              );
            })}
          </div>

          <div className="mt-4 h-5 text-xs font-medium text-rose-400">
            {errorMsg ?? ''}
          </div>
        </div>

        {/* Thumb-friendly Numeric Keypad */}
        <div className="space-y-4">
          <div className="mx-auto grid max-w-[290px] grid-cols-3 gap-3.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => appendDigit(num)}
                className="flex h-16 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.04] text-2xl font-semibold text-white tabular-nums transition hover:bg-white/[0.09] active:scale-95 active:bg-emerald-500/20"
              >
                {num}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setDigits('')}
              className="flex h-16 items-center justify-center rounded-2xl text-xs font-semibold text-slate-400 transition hover:text-white active:scale-95"
            >
              清除
            </button>

            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="flex h-16 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.04] text-2xl font-semibold text-white tabular-nums transition hover:bg-white/[0.09] active:scale-95 active:bg-emerald-500/20"
            >
              0
            </button>

            <button
              type="button"
              onClick={backspace}
              aria-label="刪除一位數"
              className="flex h-16 items-center justify-center rounded-2xl text-slate-300 transition hover:bg-white/[0.05] hover:text-white active:scale-95"
            >
              <Delete className="h-6 w-6" />
            </button>
          </div>

          {mode === 'change' && onCancelChange && (
            <button
              type="button"
              onClick={onCancelChange}
              className="w-full py-2 text-center text-xs font-medium text-slate-400 hover:text-white"
            >
              取消更改 PIN 碼
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
