import type { Advance, ParsedWebhookTransaction } from '../../src/types/finance';
import {
  matchPendingAdvance,
  parseStructuredTransaction,
  parseTransactionNotification,
} from '../../src/utils/transactionParser.js';

interface ServerlessReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
}

function getEnv(key: string): string | undefined {
  const envProcess = (
    globalThis as unknown as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;
  return envProcess?.env?.[key];
}

function makeSupabaseHeaders(anonKey: string, prefer?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: anonKey,
    'Content-Type': 'application/json',
    ...(prefer ? { Prefer: prefer } : {}),
  };
  if (anonKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${anonKey}`;
  }
  return headers;
}

async function persistToSupabase(
  parsed: ParsedWebhookTransaction
): Promise<{ persisted: boolean; action: string; detail?: string }> {
  const url = (getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL'))?.replace(
    /\/+$/,
    ''
  );
  const key = getEnv('SUPABASE_ANON_KEY') || getEnv('VITE_SUPABASE_ANON_KEY');
  if (!url || !key || parsed.kind === 'unknown' || parsed.amountHkd === null) {
    return { persisted: false, action: 'parsed_only' };
  }

  const nowIso = new Date().toISOString();

  if (parsed.kind === 'expense') {
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const res = await fetch(`${url}/rest/v1/expenses`, {
      method: 'POST',
      headers: makeSupabaseHeaders(key, 'return=minimal'),
      body: JSON.stringify([
        {
          id,
          amount_hkd: parsed.amountHkd,
          category: parsed.category,
          payment_method: parsed.paymentMethod,
          note: parsed.merchantOrNote,
          created_at: nowIso,
          source: 'webhook',
        },
      ]),
    });
    if (!res.ok) {
      return {
        persisted: false,
        action: 'supabase_error',
        detail: `HTTP ${res.status}`,
      };
    }
    return { persisted: true, action: 'expense_added', detail: id };
  }

  // income_settlement: find matching pending advance in Supabase
  const advRes = await fetch(
    `${url}/rest/v1/advances?status=eq.pending&order=created_at.asc`,
    {
      headers: makeSupabaseHeaders(key),
    }
  );
  if (!advRes.ok) {
    return {
      persisted: false,
      action: 'supabase_error',
      detail: `HTTP ${advRes.status}`,
    };
  }

  const rows = (await advRes.json()) as Array<Record<string, unknown>>;
  const pendingAdvances: Advance[] = rows.map((r) => ({
    id: String(r.id),
    personName: String(r.person_name),
    amountHkd: Number(r.amount_hkd),
    reason: String(r.reason ?? ''),
    date: String(r.date),
    createdAt: String(r.created_at),
    status: 'pending',
  }));

  const matched = matchPendingAdvance(pendingAdvances, parsed);
  if (!matched) {
    return { persisted: false, action: 'no_matching_advance' };
  }

  const patchRes = await fetch(
    `${url}/rest/v1/advances?id=eq.${encodeURIComponent(matched.id)}`,
    {
      method: 'PATCH',
      headers: makeSupabaseHeaders(key, 'return=minimal'),
      body: JSON.stringify({
        status: 'settled',
        settled_at: nowIso,
        settled_by: 'webhook',
      }),
    }
  );

  if (!patchRes.ok) {
    return {
      persisted: false,
      action: 'supabase_error',
      detail: `HTTP ${patchRes.status}`,
    };
  }

  return {
    persisted: true,
    action: 'advance_settled',
    detail: `${matched.personName} (${matched.amountHkd})`,
  };
}

/**
 * Serverless webhook endpoint: POST /api/webhook/transaction
 * Compatible with Vercel Serverless Functions, Netlify Functions, and Vite local middleware.
 *
 * Accepts TWO JSON formats (or raw plain text):
 * 1) Plain notification / email text (Gmail PayMe, bank alerts):
 *    { "text": "PayMe: You received HK$240.00 from Wing Chan..." }
 *
 * 2) Structured transaction data (iPhone Shortcuts / Apple Pay automation):
 *    { "amount": 120, "merchant": "商戶名稱", "payment_method": "信用卡或八達通" }
 */
export default async function handler(
  req: ServerlessReq,
  res: ServerlessRes
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(
      JSON.stringify({
        ok: false,
        error: 'Method not allowed. Use POST /api/webhook/transaction.',
      })
    );
    return;
  }

  try {
    let bodyObj: Record<string, unknown> | null = null;
    let rawTextFallback = '';

    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      try {
        const parsedJson = JSON.parse(trimmed) as unknown;
        if (
          parsedJson &&
          typeof parsedJson === 'object' &&
          !Array.isArray(parsedJson)
        ) {
          bodyObj = parsedJson as Record<string, unknown>;
        } else {
          rawTextFallback = trimmed;
        }
      } catch {
        rawTextFallback = trimmed;
      }
    } else if (
      req.body &&
      typeof req.body === 'object' &&
      !Array.isArray(req.body)
    ) {
      bodyObj = req.body as Record<string, unknown>;
    }

    const dryRun = Boolean(bodyObj?.dryRun);
    let parsed: ParsedWebhookTransaction;

    // Format 2: Structured payload { amount, merchant, payment_method }
    if (
      bodyObj &&
      bodyObj.amount !== undefined &&
      bodyObj.amount !== null &&
      bodyObj.amount !== ''
    ) {
      parsed = parseStructuredTransaction({
        amount: bodyObj.amount as number | string,
        merchant:
          typeof bodyObj.merchant === 'string'
            ? bodyObj.merchant
            : typeof bodyObj.note === 'string'
              ? bodyObj.note
              : undefined,
        payment_method:
          typeof bodyObj.payment_method === 'string'
            ? bodyObj.payment_method
            : typeof bodyObj.paymentMethod === 'string'
              ? bodyObj.paymentMethod
              : undefined,
        category:
          typeof bodyObj.category === 'string' ? bodyObj.category : undefined,
      });

      if (parsed.kind === 'unknown') {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            ok: false,
            receivedAt: new Date().toISOString(),
            parsed,
          })
        );
        return;
      }
    } else {
      // Format 1: Plain notification text { text }
      const text = bodyObj
        ? String(bodyObj.text ?? bodyObj.message ?? bodyObj.body ?? '')
        : rawTextFallback;

      const clientGeminiKey =
        bodyObj && typeof bodyObj.geminiApiKey === 'string'
          ? bodyObj.geminiApiKey
          : undefined;

      if (!text.trim()) {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            ok: false,
            error:
              'Invalid payload. Provide { "text": "..." } or { "amount": 120, "merchant": "...", "payment_method": "..." }.',
          })
        );
        return;
      }

      const geminiApiKey =
        getEnv('GEMINI_API_KEY') || clientGeminiKey || undefined;
      parsed = await parseTransactionNotification(text, geminiApiKey);
    }

    const storageResult = dryRun
      ? { persisted: false, action: 'dry_run' }
      : await persistToSupabase(parsed);

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        ok: parsed.kind !== 'unknown',
        receivedAt: new Date().toISOString(),
        parsed,
        ...storageResult,
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      })
    );
  }
}
