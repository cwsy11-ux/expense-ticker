import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  Webhook,
} from 'lucide-react';
import { useState } from 'react';
import {
  getCategoryMeta,
  getPaymentMeta,
  WEBHOOK_TEST_PRESETS,
} from '../constants/finance';
import { SUPABASE_SCHEMA_SQL } from '../constants/supabaseSchemaText';
import type {
  Advance,
  AppSettings,
  Expense,
  ParsedWebhookTransaction,
} from '../types/finance';
import { formatHkd } from '../utils/formatters';
import {
  parseStructuredTransaction,
  parseTransactionNotification,
  type StructuredWebhookInput,
} from '../utils/transactionParser';

export interface WebhookExecutionResult {
  parsed: ParsedWebhookTransaction;
  action:
    | 'expense_added'
    | 'pending_expense_added'
    | 'advance_settled'
    | 'advance_reminder_created'
    | 'no_match'
    | 'ignored';
  matchedAdvance?: Advance;
  createdExpense?: Expense;
}

interface SettingsViewProps {
  settings: AppSettings;
  storageKind: 'localStorage' | 'supabase';
  supabaseError: string | null;
  expensesCount: number;
  advancesCount: number;
  onUpdateSettings: (next: AppSettings) => void;
  onApplyWebhookParsed: (
    parsed: ParsedWebhookTransaction
  ) => WebhookExecutionResult;
  onResetDemoData: () => void;
  onClearAllData: () => void;
  onExportJson: () => void;
  onLockNow: () => void;
  onChangePin: () => void;
  onRetrySupabase: () => void;
  onPushCurrentToSupabase: () => void;
}

export function SettingsView({
  settings,
  storageKind,
  supabaseError,
  expensesCount,
  advancesCount,
  onUpdateSettings,
  onApplyWebhookParsed,
  onResetDemoData,
  onClearAllData,
  onExportJson,
  onLockNow,
  onChangePin,
  onRetrySupabase,
  onPushCurrentToSupabase,
}: SettingsViewProps) {
  const [simText, setSimText] = useState(WEBHOOK_TEST_PRESETS[0].text);
  const [geminiDraft, setGeminiDraft] = useState(settings.geminiApiKey ?? '');
  const [testing, setTesting] = useState(false);
  const [lastResult, setLastResult] = useState<WebhookExecutionResult | null>(
    null
  );
  const [apiTransport, setApiTransport] = useState<'server' | 'fallback' | null>(
    null
  );
  const [copiedSql, setCopiedSql] = useState(false);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSaveGeminiKey = () => {
    onUpdateSettings({
      ...settings,
      geminiApiKey: geminiDraft.trim() || undefined,
    });
  };

  const handleSimulateWebhook = async () => {
    const trimmed = simText.trim();
    if (!trimmed) return;
    setTesting(true);
    try {
      let parsed: ParsedWebhookTransaction | null = null;
      let usedTransport: 'server' | 'fallback' = 'server';

      let structuredInput: StructuredWebhookInput | null = null;
      if (trimmed.startsWith('{')) {
        try {
          const maybeJson = JSON.parse(trimmed) as Record<string, unknown>;
          if (
            maybeJson &&
            typeof maybeJson === 'object' &&
            maybeJson.amount !== undefined
          ) {
            structuredInput = maybeJson as unknown as StructuredWebhookInput;
          }
        } catch {
          // Treat as raw text if invalid JSON
        }
      }

      const requestBody = structuredInput
        ? { ...structuredInput, geminiApiKey: settings.geminiApiKey, dryRun: true }
        : { text: simText, geminiApiKey: settings.geminiApiKey, dryRun: true };

      try {
        const res = await fetch('/api/webhook/transaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            parsed?: ParsedWebhookTransaction;
          };
          if (data?.parsed) parsed = data.parsed;
        }
      } catch {
        // Fallback to local parser when deployed on pure static hosting without serverless
      }

      if (!parsed) {
        usedTransport = 'fallback';
        parsed = structuredInput
          ? parseStructuredTransaction(structuredInput)
          : await parseTransactionNotification(simText, settings.geminiApiKey);
      }

      setApiTransport(usedTransport);
      const outcome = onApplyWebhookParsed(parsed);
      setLastResult(outcome);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Notification Simulator Test Box */}
      <section className="rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-[#111928] to-[#0D121C] p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
              <Webhook className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                模擬收到通知測試框
              </h2>
              <p className="text-[11px] text-slate-400">
                測試 Gmail PayMe / 銀行通知自動記帳與抵銷墊支
              </p>
            </div>
          </div>
          <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
            /api/webhook/transaction
          </span>
        </div>

        {/* One-tap HK Notification Presets */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {WEBHOOK_TEST_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSimText(preset.text)}
              className={`rounded-xl border px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
                simText === preset.text
                  ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                  : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <textarea
          rows={4}
          value={simText}
          onChange={(e) => setSimText(e.target.value)}
          placeholder="貼上 PayMe 電郵通知或銀行簽賬 SMS 文字..."
          className="mt-3 w-full rounded-2xl border border-white/10 bg-[#080B11] p-3 text-xs leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400/60"
        />

        <button
          type="button"
          disabled={testing || !simText.trim()}
          onClick={handleSimulateWebhook}
          className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-xs font-bold text-slate-950 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          {testing ? '解析通知中...' : '送出模擬通知並即時執行'}
        </button>

        {/* Live Result Banner */}
        {lastResult && (
          <div className="mt-3 space-y-2 rounded-2xl border border-white/10 bg-[#080B11] p-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                {lastResult.action === 'advance_settled' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>
                      已自動核銷墊支：{lastResult.matchedAdvance?.personName} (
                      {formatHkd(lastResult.matchedAdvance?.amountHkd ?? 0)})
                    </span>
                  </>
                ) : lastResult.action === 'advance_reminder_created' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-amber-400" />
                    <span>
                      已新增 PayMe 收款墊支提醒：
                      {lastResult.matchedAdvance?.personName} (
                      {formatHkd(lastResult.matchedAdvance?.amountHkd ?? 0)})
                    </span>
                  </>
                ) : lastResult.action === 'pending_expense_added' ? (
                  <>
                    <Bot className="h-4 w-4 text-cyan-400" />
                    <span>
                      已加入「待確認」簽賬（未計入總支出）：
                      {formatHkd(lastResult.createdExpense?.amountHkd ?? 0)}
                    </span>
                  </>
                ) : lastResult.action === 'expense_added' ? (
                  <>
                    <Bot className="h-4 w-4 text-cyan-400" />
                    <span>
                      已自動新增支出：
                      {formatHkd(lastResult.createdExpense?.amountHkd ?? 0)}
                    </span>
                  </>
                ) : lastResult.action === 'no_match' ? (
                  <span className="text-amber-300">
                    識別為 PayMe 收款，但待收款清單未找到相符項目
                  </span>
                ) : lastResult.parsed.kind === 'transfer_ignored' ? (
                  <span className="text-amber-300">
                    {lastResult.parsed.explanation}
                  </span>
                ) : (
                  <span className="text-rose-300">
                    未能識別交易：{lastResult.parsed.explanation}
                  </span>
                )}
              </div>
              <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                {lastResult.parsed.parserUsed.toUpperCase()} ·{' '}
                {apiTransport === 'server' ? 'API 路由' : '本地解析'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-400">
              <div>
                類型：
                <span className="text-slate-200">
                  {lastResult.parsed.kind === 'income_settlement'
                    ? 'PayMe 收款入帳'
                    : lastResult.parsed.kind === 'pending_expense'
                      ? '網上信用卡（待確認）'
                      : lastResult.parsed.kind === 'transfer_ignored'
                        ? '內部增值 / 轉帳（已略過）'
                        : lastResult.parsed.kind === 'expense'
                          ? '消費支出'
                          : '未知'}
                </span>
              </div>
              <div>
                支付：
                <span className="text-slate-200">
                  {getPaymentMeta(lastResult.parsed.paymentMethod).label}
                </span>
              </div>
              <div>
                分類：
                <span className="text-slate-200">
                  {getCategoryMeta(lastResult.parsed.category).label}
                </span>
              </div>
              <div>
                對象/備註：
                <span className="text-slate-200">
                  {lastResult.parsed.personName ||
                    lastResult.parsed.merchantOrNote ||
                    '—'}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Optional Gemini API Key for AI Parsing */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#101520] p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-400" />
          <h3 className="text-sm font-bold text-white">
            Gemini API 智能解析（選填）
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          預設已內置香港銀行 / PayMe / 八達通正則規則（零延遲離線可用）。如需處理複雜電郵格式，可填寫 Gemini API Key 或於伺服器設定環境變數{' '}
          <code className="rounded bg-white/[0.07] px-1 py-0.5 text-[11px] text-slate-200">
            GEMINI_API_KEY
          </code>
          。
        </p>
        <div className="mt-2.5 flex gap-2">
          <div className="relative flex-1">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="password"
              value={geminiDraft}
              onChange={(e) => setGeminiDraft(e.target.value)}
              placeholder="AIza... (僅存於本機 localStorage)"
              className="w-full rounded-xl border border-white/10 bg-[#090C12] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-600 outline-none focus:border-violet-400/50"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveGeminiKey}
            className="rounded-xl border border-violet-400/30 bg-violet-500/15 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
          >
            儲存
          </button>
        </div>
      </section>

      {/* Automation Webhook Endpoint Reference */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#101520] p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-white">
          iPhone 捷徑 / Gmail 雙格式串接說明
        </h3>
        <div>
          <div className="mb-1 text-[11px] font-medium text-slate-400">
            1. iPhone Apple Pay 交易自動化（結構化 JSON）：
          </div>
          <pre className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#080B10] p-3 text-[11px] leading-relaxed text-slate-300">
{`POST /api/webhook/transaction
{
  "amount": 120,
  "merchant": "商戶名稱",
  "payment_method": "信用卡或八達通"
}`}
          </pre>
        </div>
        <div>
          <div className="mb-1 text-[11px] font-medium text-slate-400">
            2. Gmail PayMe 電郵 / 通知截圖純文字：
          </div>
          <pre className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#080B10] p-3 text-[11px] leading-relaxed text-slate-300">
{`POST /api/webhook/transaction
{
  "text": "You received HK$240.00 from Wing Chan"
}`}
          </pre>
        </div>
      </section>

      {/* Security & 4-Digit PIN Lock */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#101520] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <div>
              <div className="text-sm font-bold text-white">
                4 位數 PIN 碼安全鎖定
              </div>
              <div className="text-[11px] text-slate-400">
                每次開啟頁面均須輸入 PIN 碼才能檢視帳目
              </div>
            </div>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            已啟用
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onChangePin}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            更改 PIN 碼
          </button>
          <button
            type="button"
            onClick={onLockNow}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Lock className="h-3.5 w-3.5" />
            立即鎖定畫面
          </button>
        </div>
      </section>

      {/* Storage & Data Management */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#101520] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <div>
              <div className="text-sm font-bold text-white">儲存引擎狀態</div>
              <div className="text-[11px] text-slate-400">
                支出 {expensesCount} 筆 · 墊支 {advancesCount} 筆
              </div>
            </div>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              storageKind === 'supabase' && !supabaseError
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {storageKind === 'supabase' && !supabaseError
              ? 'Supabase 已連線'
              : supabaseError
                ? 'Supabase 待建表（暫用本機）'
                : 'localStorage 本機'}
          </span>
        </div>

        {supabaseError && (
          <div className="space-y-2 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <div className="font-semibold">{supabaseError}</div>
                <div className="text-[11px] text-amber-200/80">
                  請複製下方 SQL 並貼到你的 Supabase SQL Editor 執行一次，完成後點擊「重新測試連線」。
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-amber-400/35 bg-amber-400/15 text-xs font-semibold text-amber-100 hover:bg-amber-400/25"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedSql ? '已複製 SQL！' : '複製建表 SQL'}
              </button>
              <button
                type="button"
                onClick={onRetrySupabase}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl bg-amber-400 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新測試連線
              </button>
            </div>
          </div>
        )}

        {storageKind === 'supabase' && !supabaseError && (
          <button
            type="button"
            onClick={onPushCurrentToSupabase}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            立即同步當前資料到 Supabase
          </button>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] text-xs font-semibold text-slate-200 hover:bg-white/[0.07]"
          >
            <Download className="h-3.5 w-3.5" />
            匯出
          </button>
          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-amber-400/25 bg-amber-400/10 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重設示範
          </button>
          <button
            type="button"
            onClick={onClearAllData}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-rose-500/25 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            清空資料
          </button>
        </div>
      </section>
    </div>
  );
}
