import type { Advance, ParsedWebhookTransaction } from '../../src/types/finance.js';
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

function pickField(
  obj: Record<string, unknown>,
  keys: string[]
): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return undefined;
}

async function persistToSupabase(
  parsed: ParsedWebhookTransaction
): Promise<{
  persisted: boolean;
  action: string;
  skipped?: boolean;
  status?: string;
  reason?: string;
  detail?: string;
}> {
  if (parsed.kind === 'transfer_ignored') {
    return { persisted: false, action: 'transfer_ignored' };
  }

  const url = (getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL'))?.replace(
    /\/+$/,
    ''
  );
  const key = getEnv('SUPABASE_ANON_KEY') || getEnv('VITE_SUPABASE_ANON_KEY');
  if (!url || !key || parsed.kind === 'unknown' || parsed.amountHkd === null) {
    console.log('[webhook/transaction] Skipping Supabase write', {
      hasUrl: Boolean(url),
      hasKey: Boolean(key),
      kind: parsed.kind,
      amountHkd: parsed.amountHkd,
    });
    return { persisted: false, action: 'parsed_only' };
  }

  const nowIso = new Date().toISOString();

  if (parsed.kind === 'expense' || parsed.kind === 'pending_expense') {
    // 1. Check Supabase for existing expense with same amount within ±2 days
    const nowMs = Date.now();
    const twoDaysBefore = new Date(nowMs - 2 * 24 * 60 * 60 * 1000).toISOString();
    const twoDaysAfter = new Date(nowMs + 2 * 24 * 60 * 60 * 1000).toISOString();

    const dupQueryUrl =
      `${url}/rest/v1/expenses?select=id,note,source,created_at,status` +
      `&amount_hkd=eq.${encodeURIComponent(String(parsed.amountHkd))}` +
      `&created_at=gte.${encodeURIComponent(twoDaysBefore)}` +
      `&created_at=lte.${encodeURIComponent(twoDaysAfter)}` +
      `&limit=1`;

    const dupRes = await fetch(dupQueryUrl, {
      headers: makeSupabaseHeaders(key),
    });

    if (!dupRes.ok) {
      const errText = await dupRes.text().catch(() => '');
      console.error('[webhook/transaction] Supabase duplicate check failed:', {
        status: dupRes.status,
        errText,
      });
      return {
        persisted: false,
        action: 'supabase_error',
        detail: `HTTP ${dupRes.status}: ${errText}`,
      };
    }

    const existing = (await dupRes.json()) as Array<Record<string, unknown>>;

    // 2. Skip insert if duplicate exists (still return HTTP 200 so GAS marks it synced)
    if (existing && existing.length > 0) {
      console.log('[webhook/transaction] Duplicate within ±2 days detected, skipping insert:', {
        existing: existing[0],
        incomingAmountHkd: parsed.amountHkd,
        incomingNote: parsed.merchantOrNote,
      });
      return {
        persisted: false,
        action: 'duplicate_skipped',
        skipped: true,
        status: 'skipped',
        reason: 'duplicate_within_2_days',
        detail: String(existing[0].id ?? ''),
      };
    }

    // 3. No duplicate found — insert expense
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const status =
      parsed.kind === 'pending_expense' ? 'pending_confirmation' : 'confirmed';
    const row = {
      id,
      amount_hkd: parsed.amountHkd,
      category: parsed.category,
      payment_method: parsed.paymentMethod,
      note: parsed.merchantOrNote,
      created_at: nowIso,
      source: 'webhook',
      status,
    };

    const res = await fetch(`${url}/rest/v1/expenses`, {
      method: 'POST',
      headers: makeSupabaseHeaders(key, 'return=minimal'),
      body: JSON.stringify([row]),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[webhook/transaction] Supabase expense insert failed:', {
        status: res.status,
        errText,
        row,
      });
      return {
        persisted: false,
        action: 'supabase_error',
        detail: `HTTP ${res.status}: ${errText}`,
      };
    }
    console.log('[webhook/transaction] Supabase expense inserted:', row);
    return {
      persisted: true,
      action:
        parsed.kind === 'pending_expense'
          ? 'pending_expense_added'
          : 'expense_added',
      detail: id,
    };
  }

  // income_settlement: find matching pending advance in Supabase
  const advRes = await fetch(
    `${url}/rest/v1/advances?status=eq.pending&order=created_at.asc`,
    {
      headers: makeSupabaseHeaders(key),
    }
  );
  if (!advRes.ok) {
    const errText = await advRes.text().catch(() => '');
    console.error('[webhook/transaction] Supabase advances query failed:', {
      status: advRes.status,
      errText,
    });
    return {
      persisted: false,
      action: 'supabase_error',
      detail: `HTTP ${advRes.status}: ${errText}`,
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
    // No matching existing advance: create a new pending advance entry as a reminder
    const advId = `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newAdvRow = {
      id: advId,
      person_name: parsed.personName || 'PayMe 付款人',
      amount_hkd: parsed.amountHkd,
      reason:
        parsed.merchantOrNote && parsed.merchantOrNote !== 'PayMe 消費'
          ? `PayMe 收款待對帳 · ${parsed.merchantOrNote}`
          : 'PayMe 收款（待確認）',
      date: nowIso.slice(0, 10),
      created_at: nowIso,
      status: 'pending',
    };

    const advInsertRes = await fetch(`${url}/rest/v1/advances`, {
      method: 'POST',
      headers: makeSupabaseHeaders(key, 'return=minimal'),
      body: JSON.stringify([newAdvRow]),
    });

    if (!advInsertRes.ok) {
      const errText = await advInsertRes.text().catch(() => '');
      console.error('[webhook/transaction] Supabase advance reminder insert failed:', {
        status: advInsertRes.status,
        errText,
      });
      return {
        persisted: false,
        action: 'supabase_error',
        detail: `HTTP ${advInsertRes.status}: ${errText}`,
      };
    }

    console.log('[webhook/transaction] Created PayMe advance reminder:', newAdvRow);
    return {
      persisted: true,
      action: 'advance_reminder_created',
      detail: `${newAdvRow.person_name} (${newAdvRow.amount_hkd})`,
    };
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
    const errText = await patchRes.text().catch(() => '');
    console.error('[webhook/transaction] Supabase advance settle failed:', {
      status: patchRes.status,
      errText,
      advanceId: matched.id,
    });
    return {
      persisted: false,
      action: 'supabase_error',
      detail: `HTTP ${patchRes.status}: ${errText}`,
    };
  }

  console.log('[webhook/transaction] Supabase advance settled:', {
    id: matched.id,
    personName: matched.personName,
    amountHkd: matched.amountHkd,
  });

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
 * 2) Structured transaction data (iPhone Shortcuts / Apple Pay / Octopus automation):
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
    console.log('[webhook/transaction] Incoming request:', {
      contentType: req.headers?.['content-type'],
      bodyType: typeof req.body,
      rawBody:
        typeof req.body === 'string'
          ? req.body.slice(0, 500)
          : req.body,
    });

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

    const structuredAmount = bodyObj
      ? pickField(bodyObj, ['amount', 'Amount', '金額'])
      : undefined;

    // Format 2: Structured payload { amount, merchant, payment_method }
    if (bodyObj && structuredAmount !== undefined) {
      const structuredMerchant = pickField(bodyObj, [
        'merchant',
        'Merchant',
        'name',
        'Name',
        '商戶',
        'note',
        'Note',
      ]);
      const structuredPayment = pickField(bodyObj, [
        'payment_method',
        'paymentMethod',
        'payment',
        'card',
        'Card',
        '卡',
        '支付方式',
      ]);
      const structuredCategory = pickField(bodyObj, ['category', 'Category']);

      parsed = parseStructuredTransaction({
        amount: structuredAmount as number | string,
        merchant:
          structuredMerchant !== undefined ? String(structuredMerchant) : undefined,
        payment_method:
          structuredPayment !== undefined ? String(structuredPayment) : undefined,
        category:
          structuredCategory !== undefined ? String(structuredCategory) : undefined,
      });

      console.log('[webhook/transaction] Parsed structured payload:', {
        kind: parsed.kind,
        amountHkd: parsed.amountHkd,
        paymentMethod: parsed.paymentMethod,
        category: parsed.category,
        merchantOrNote: parsed.merchantOrNote,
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
        console.warn('[webhook/transaction] Empty payload received');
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

      console.log('[webhook/transaction] Parsed text payload:', {
        kind: parsed.kind,
        amountHkd: parsed.amountHkd,
        paymentMethod: parsed.paymentMethod,
        category: parsed.category,
        merchantOrNote: parsed.merchantOrNote,
        personName: parsed.personName,
        parserUsed: parsed.parserUsed,
      });
    }

    if (parsed.kind === 'unknown') {
      console.warn('[webhook/transaction] Unable to parse notification:', {
        explanation: parsed.explanation,
        rawTextPreview: parsed.rawText.slice(0, 200),
      });
      res.statusCode = 422;
      res.end(
        JSON.stringify({
          ok: false,
          error: parsed.explanation,
          receivedAt: new Date().toISOString(),
          parsed,
          persisted: false,
          action: 'parse_failed',
        })
      );
      return;
    }

    const storageResult = dryRun
      ? { persisted: false, action: 'dry_run' }
      : await persistToSupabase(parsed);

    const writeFailed =
      !dryRun &&
      parsed.kind !== 'transfer_ignored' &&
      !storageResult.persisted &&
      (storageResult.action === 'supabase_error' ||
        storageResult.action === 'parsed_only');

    if (writeFailed) {
      res.statusCode = storageResult.action === 'supabase_error' ? 502 : 500;
      res.end(
        JSON.stringify({
          ok: false,
          error:
            storageResult.detail ||
            'Transaction was parsed but NOT written to Supabase. Check SUPABASE_URL / SUPABASE_ANON_KEY env vars.',
          receivedAt: new Date().toISOString(),
          parsed,
          ...storageResult,
        })
      );
      return;
    }

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        ok: true,
        receivedAt: new Date().toISOString(),
        parsed,
        ...storageResult,
      })
    );
  } catch (err) {
    console.error('[webhook/transaction] Unhandled error:', err);
    res.statusCode = 500;
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Internal server error',
      })
    );
  }
}
