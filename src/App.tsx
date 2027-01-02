import { AlertTriangle, CheckCircle2, Copy, Lock, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdvanceWidget } from './components/AdvanceWidget';
import { type AppTab, BottomDock } from './components/BottomDock';
import { EditExpenseSheet } from './components/EditExpenseSheet';
import { ExpenseList } from './components/ExpenseList';
import { PendingConfirmationsCard } from './components/PendingConfirmationsCard';
import { PinLockScreen } from './components/PinLockScreen';
import { type QuickAddPayload, QuickAddSheet } from './components/QuickAddSheet';
import {
  SettingsView,
  type WebhookExecutionResult,
} from './components/SettingsView';
import { TickerBoard } from './components/TickerBoard';
import { DEFAULT_MONTHLY_BUDGET_HKD } from './constants/finance';
import { SUPABASE_SCHEMA_SQL } from './constants/supabaseSchemaText';
import { getStorageAdapter, type StorageAdapter } from './services/storage';
import { LocalStorageAdapter } from './services/storage/localStorageAdapter';
import { SupabaseSchemaError } from './services/storage/supabaseAdapter';
import type {
  Advance,
  AppSettings,
  Expense,
  ParsedWebhookTransaction,
} from './types/finance';
import {
  formatHkd,
  isSameLocalDay,
  isSameLocalMonth,
} from './utils/formatters';
import { getLocalPinHash, setLocalPinHash } from './utils/pinAuth';
import { matchPendingAdvance } from './utils/transactionParser';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function App() {
  const primaryStorage = useMemo(() => getStorageAdapter(), []);
  const localFallback = useMemo(() => new LocalStorageAdapter(), []);

  const [activeStorage, setActiveStorage] =
    useState<StorageAdapter>(primaryStorage);
  const [supabaseError, setSupabaseError] = useState<string | null>(null);
  const [copiedBannerSql, setCopiedBannerSql] = useState(false);

  const [pinHash, setPinHash] = useState<string | null>(() =>
    getLocalPinHash()
  );
  const [unlocked, setUnlocked] = useState(false);
  const [changingPin, setChangingPin] = useState(false);

  const [loaded, setLoaded] = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [advances, setAdvances] = useState<Advance[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    monthlyBudgetHkd: DEFAULT_MONTHLY_BUDGET_HKD,
  });

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadFromStorage = useCallback(async () => {
    setLoaded(false);
    try {
      const data = await primaryStorage.loadState();
      setActiveStorage(primaryStorage);
      setSupabaseError(null);
      setExpenses(data.expenses);
      setAdvances(data.advances);
      setSettings(data.settings);
      if (data.settings.pinHash) {
        setPinHash(data.settings.pinHash);
        setLocalPinHash(data.settings.pinHash);
      }
      setLoaded(true);
    } catch (err) {
      const fallbackData = await localFallback.loadState();
      setActiveStorage(localFallback);
      setExpenses(fallbackData.expenses);
      setAdvances(fallbackData.advances);
      setSettings(fallbackData.settings);

      if (err instanceof SupabaseSchemaError) {
        setSupabaseError(err.message);
      } else if (primaryStorage.kind === 'supabase') {
        setSupabaseError(
          '無法連線至 Supabase，目前暫以本機儲存運作。'
        );
      }
      setLoaded(true);
    }
  }, [localFallback, primaryStorage]);

  useEffect(() => {
    void loadFromStorage();
  }, [loadFromStorage]);

  const persistExpenses = (next: Expense[]) => {
    setExpenses(next);
    void activeStorage.saveExpenses(next).catch(() => {
      void localFallback.saveExpenses(next);
    });
  };

  const persistAdvances = (next: Advance[]) => {
    setAdvances(next);
    void activeStorage.saveAdvances(next).catch(() => {
      void localFallback.saveAdvances(next);
    });
  };

  const persistSettings = (next: AppSettings) => {
    setSettings(next);
    void activeStorage.saveSettings(next).catch(() => {
      void localFallback.saveSettings(next);
    });
  };

  const handlePinUnlock = (verifiedOrNewHash: string) => {
    setLocalPinHash(verifiedOrNewHash);
    setPinHash(verifiedOrNewHash);
    setUnlocked(true);

    const wasChanging = changingPin;
    setChangingPin(false);

    if (settings.pinHash !== verifiedOrNewHash) {
      persistSettings({ ...settings, pinHash: verifiedOrNewHash });
    }
    if (wasChanging) {
      showToast('4 位數 PIN 碼已更新');
    }
  };

  const confirmedExpenses = useMemo(
    () => expenses.filter((e) => e.status !== 'pending_confirmation'),
    [expenses]
  );

  const pendingExpenses = useMemo(
    () => expenses.filter((e) => e.status === 'pending_confirmation'),
    [expenses]
  );

  // Core Ticker Calculations (all in HKD, excluding pending_confirmation items)
  const { todaySpendHkd, monthSpendHkd } = useMemo(() => {
    const now = new Date();
    let today = 0;
    let month = 0;
    for (const exp of confirmedExpenses) {
      if (isSameLocalMonth(exp.createdAt, now)) {
        month += exp.amountHkd;
        if (isSameLocalDay(exp.createdAt, now)) {
          today += exp.amountHkd;
        }
      }
    }
    return {
      todaySpendHkd: Math.round(today * 100) / 100,
      monthSpendHkd: Math.round(month * 100) / 100,
    };
  }, [confirmedExpenses]);

  const handleQuickAddSubmit = (payload: QuickAddPayload) => {
    const nowIso = new Date().toISOString();
    const expId = makeId('exp');
    const advId = payload.advance ? makeId('adv') : undefined;

    const newExpense: Expense = {
      id: expId,
      amountHkd: payload.amountHkd,
      originalAmount: payload.originalAmount,
      originalCurrency: payload.originalCurrency,
      fxRateToHkd: payload.fxRateToHkd,
      category: payload.category,
      paymentMethod: payload.paymentMethod,
      note: payload.note,
      createdAt: nowIso,
      source: 'manual',
      linkedAdvanceId: advId,
    };

    persistExpenses([newExpense, ...expenses]);

    if (payload.advance && advId) {
      const newAdvance: Advance = {
        id: advId,
        personName: payload.advance.personName,
        amountHkd: payload.advance.amountHkd,
        reason: payload.note || '墊支款項',
        date: nowIso.slice(0, 10),
        createdAt: nowIso,
        status: 'pending',
        linkedExpenseId: expId,
      };
      persistAdvances([newAdvance, ...advances]);
      showToast(
        `已記帳 ${formatHkd(payload.amountHkd)}，並新增 ${payload.advance.personName} 待收墊支`
      );
    } else {
      showToast(`已記一筆 ${formatHkd(payload.amountHkd)}`);
    }
  };

  const handleAddAdvance = (input: {
    personName: string;
    amountHkd: number;
    reason: string;
    date: string;
  }) => {
    const newAdvance: Advance = {
      id: makeId('adv'),
      personName: input.personName,
      amountHkd: input.amountHkd,
      reason: input.reason,
      date: input.date,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    persistAdvances([newAdvance, ...advances]);
    showToast(`已新增 ${input.personName} 墊支 ${formatHkd(input.amountHkd)}`);
  };

  const handleSettleAdvance = (id: string) => {
    const nowIso = new Date().toISOString();
    const next = advances.map((a) =>
      a.id === id
        ? {
            ...a,
            status: 'settled' as const,
            settledAt: nowIso,
            settledBy: 'manual' as const,
          }
        : a
    );
    persistAdvances(next);
    const settled = advances.find((a) => a.id === id);
    if (settled) {
      showToast(`已核銷 ${settled.personName} ${formatHkd(settled.amountHkd)}`);
    }
  };

  const handleReopenAdvance = (id: string) => {
    const next = advances.map((a) =>
      a.id === id
        ? {
            ...a,
            status: 'pending' as const,
            settledAt: undefined,
            settledBy: undefined,
          }
        : a
    );
    persistAdvances(next);
  };

  const handleDeleteAdvance = (id: string) => {
    persistAdvances(advances.filter((a) => a.id !== id));
  };

  const handleDeleteExpense = (id: string) => {
    persistExpenses(expenses.filter((e) => e.id !== id));
  };

  const handleSaveEditedExpense = (updated: Expense) => {
    const next = expenses.map((e) => (e.id === updated.id ? updated : e));
    persistExpenses(next);
    showToast(`已更新支出：${updated.note || '支出紀錄'} ${formatHkd(updated.amountHkd)}`);
  };

  const handleConfirmPendingExpense = (id: string) => {
    const target = expenses.find((e) => e.id === id);
    const next = expenses.map((e) =>
      e.id === id ? { ...e, status: 'confirmed' as const } : e
    );
    persistExpenses(next);
    if (target) {
      showToast(`已確認計入支出：${target.note} ${formatHkd(target.amountHkd)}`);
    }
  };

  const handleApplyWebhookParsed = (
    parsed: ParsedWebhookTransaction
  ): WebhookExecutionResult => {
    if (parsed.kind === 'transfer_ignored') {
      showToast('已略過內部增值／轉帳，不計入支出');
      return { parsed, action: 'ignored' };
    }

    if (parsed.kind === 'unknown' || parsed.amountHkd === null) {
      return { parsed, action: 'ignored' };
    }

    if (parsed.kind === 'income_settlement') {
      const matched = matchPendingAdvance(advances, parsed);
      if (!matched) {
        const nowIso = new Date().toISOString();
        const reminder: Advance = {
          id: makeId('adv'),
          personName: parsed.personName || 'PayMe 付款人',
          amountHkd: parsed.amountHkd,
          reason:
            parsed.merchantOrNote && parsed.merchantOrNote !== 'PayMe 消費'
              ? `PayMe 收款待對帳 · ${parsed.merchantOrNote}`
              : 'PayMe 收款（待確認）',
          date: nowIso.slice(0, 10),
          createdAt: nowIso,
          status: 'pending',
        };
        persistAdvances([reminder, ...advances]);
        showToast(
          `收到 PayMe ${formatHkd(parsed.amountHkd)}，已新增至墊支待收款提醒`
        );
        return {
          parsed,
          action: 'advance_reminder_created',
          matchedAdvance: reminder,
        };
      }

      const nowIso = new Date().toISOString();
      const next = advances.map((a) =>
        a.id === matched.id
          ? {
              ...a,
              status: 'settled' as const,
              settledAt: nowIso,
              settledBy: 'webhook' as const,
            }
          : a
      );
      persistAdvances(next);
      showToast(
        `PayMe 自動核銷：${matched.personName} ${formatHkd(matched.amountHkd)}`
      );
      return {
        parsed,
        action: 'advance_settled',
        matchedAdvance: matched,
      };
    }

    if (parsed.kind === 'pending_expense') {
      const pendingExp: Expense = {
        id: makeId('exp'),
        amountHkd: parsed.amountHkd,
        category: parsed.category,
        paymentMethod: parsed.paymentMethod,
        note: parsed.merchantOrNote,
        createdAt: new Date().toISOString(),
        source: 'webhook',
        status: 'pending_confirmation',
      };
      persistExpenses([pendingExp, ...expenses]);
      showToast(
        `待確認簽賬：${pendingExp.note} ${formatHkd(pendingExp.amountHkd)}`
      );
      return {
        parsed,
        action: 'pending_expense_added',
        createdExpense: pendingExp,
      };
    }

    const created: Expense = {
      id: makeId('exp'),
      amountHkd: parsed.amountHkd,
      category: parsed.category,
      paymentMethod: parsed.paymentMethod,
      note: parsed.merchantOrNote,
      createdAt: new Date().toISOString(),
      source: 'webhook',
      status: 'confirmed',
    };
    persistExpenses([created, ...expenses]);
    showToast(`自動記帳：${created.note} ${formatHkd(created.amountHkd)}`);
    return {
      parsed,
      action: 'expense_added',
      createdExpense: created,
    };
  };

  const handleResetDemo = async () => {
    const demo = await activeStorage.resetDemoData();
    setExpenses(demo.expenses);
    setAdvances(demo.advances);
    setSettings({ ...demo.settings, pinHash: pinHash ?? undefined });
    showToast('已重設為香港示範資料');
  };

  const handleClearAll = async () => {
    const empty = await activeStorage.clearAll();
    setExpenses(empty.expenses);
    setAdvances(empty.advances);
    setSettings({ ...empty.settings, pinHash: pinHash ?? undefined });
    showToast('已清空所有紀錄');
  };

  const handlePushCurrentToSupabase = async () => {
    if (primaryStorage.kind !== 'supabase') return;
    try {
      await Promise.all([
        primaryStorage.saveExpenses(expenses),
        primaryStorage.saveAdvances(advances),
        primaryStorage.saveSettings({
          ...settings,
          pinHash: pinHash ?? settings.pinHash,
        }),
      ]);
      showToast('已同步所有資料到 Supabase');
    } catch {
      showToast('同步失敗，請檢查 Supabase 資料表設定');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ expenses, advances, settings }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-ticker-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyBannerSql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedBannerSql(true);
      window.setTimeout(() => setCopiedBannerSql(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  if (!unlocked || changingPin) {
    return (
      <PinLockScreen
        existingPinHash={pinHash}
        mode={changingPin ? 'change' : 'unlock'}
        onUnlock={handlePinUnlock}
        onCancelChange={() => setChangingPin(false)}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#05070B] text-slate-100">
      {/* Centered mobile-proportioned shell */}
      <div className="mx-auto min-h-dvh w-full max-w-[430px] border-x border-white/[0.05] bg-[#090B10] shadow-[0_0_80px_rgba(0,0,0,0.9)]">
        {/* Top safe header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.05] bg-[#090B10]/85 px-4 pb-3 pt-[calc(0.85rem+env(safe-area-inset-top))] backdrop-blur-lg">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 text-xs font-black text-slate-950">
              HK$
            </div>
            <div>
              <h1 className="text-sm font-bold leading-none text-white">
                Expense Ticker
              </h1>
              <p className="mt-0.5 text-[10px] text-slate-400">
                {activeStorage.kind === 'supabase'
                  ? 'Supabase 雲端同步'
                  : '香港日常・旅遊記帳與墊支'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.08] active:scale-95"
          >
            <Lock className="h-3 w-3 text-emerald-400" />
            <span>鎖定</span>
          </button>
        </header>

        {/* Floating Toast */}
        {toastMessage && (
          <div className="fixed left-1/2 top-14 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-emerald-400/30 bg-[#101A24]/95 px-3.5 py-2 text-xs font-semibold text-emerald-300 shadow-2xl backdrop-blur-md">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="whitespace-nowrap">{toastMessage}</span>
          </div>
        )}

        {/* Main Scrollable Content (padded for bottom thumb dock) */}
        <main className="space-y-4 px-4 pb-28 pt-4">
          {supabaseError && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="font-semibold">{supabaseError}</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopyBannerSql}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedBannerSql ? '已複製 SQL' : '複製建表 SQL'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadFromStorage()}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                    >
                      <RefreshCw className="h-3 w-3" />
                      重新連線
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!loaded ? (
            <div className="py-16 text-center text-xs text-slate-500">
              連線 Supabase 載入財務資料中...
            </div>
          ) : activeTab === 'home' ? (
            <>
              <TickerBoard
                todaySpendHkd={todaySpendHkd}
                monthSpendHkd={monthSpendHkd}
                monthlyBudgetHkd={settings.monthlyBudgetHkd}
                onUpdateBudget={(nextBudget) => {
                  persistSettings({ ...settings, monthlyBudgetHkd: nextBudget });
                  showToast(`本月預算已更新為 ${formatHkd(nextBudget, false)}`);
                }}
              />

              <PendingConfirmationsCard
                items={pendingExpenses}
                onConfirm={handleConfirmPendingExpense}
                onEdit={setEditingExpense}
                onDismiss={handleDeleteExpense}
              />

              <AdvanceWidget
                advances={advances}
                onAddAdvance={handleAddAdvance}
                onSettleAdvance={handleSettleAdvance}
                onReopenAdvance={handleReopenAdvance}
                onDeleteAdvance={handleDeleteAdvance}
              />

              <ExpenseList
                expenses={confirmedExpenses}
                onEditExpense={setEditingExpense}
                onDeleteExpense={handleDeleteExpense}
                limit={4}
                onSeeAll={() => setActiveTab('history')}
              />
            </>
          ) : activeTab === 'history' ? (
            <ExpenseList
              expenses={confirmedExpenses}
              onEditExpense={setEditingExpense}
              onDeleteExpense={handleDeleteExpense}
              title="所有支出明細"
            />
          ) : (
            <SettingsView
              settings={settings}
              storageKind={primaryStorage.kind}
              supabaseError={supabaseError}
              expensesCount={expenses.length}
              advancesCount={advances.length}
              onUpdateSettings={(next) => {
                persistSettings(next);
                showToast('設定已儲存');
              }}
              onApplyWebhookParsed={handleApplyWebhookParsed}
              onResetDemoData={handleResetDemo}
              onClearAllData={handleClearAll}
              onExportJson={handleExportJson}
              onLockNow={() => setUnlocked(false)}
              onChangePin={() => setChangingPin(true)}
              onRetrySupabase={() => void loadFromStorage()}
              onPushCurrentToSupabase={() => void handlePushCurrentToSupabase()}
            />
          )}
        </main>

        <BottomDock
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onOpenQuickAdd={() => setQuickAddOpen(true)}
        />

        <QuickAddSheet
          open={quickAddOpen}
          onClose={() => setQuickAddOpen(false)}
          onSubmit={handleQuickAddSubmit}
        />

        <EditExpenseSheet
          expense={editingExpense}
          onClose={() => setEditingExpense(null)}
          onSave={handleSaveEditedExpense}
        />
      </div>
    </div>
  );
}

export default App;
