import {
  createDemoState,
  DEFAULT_MONTHLY_BUDGET_HKD,
} from '../../constants/finance';
import type {
  Advance,
  AppDataState,
  AppSettings,
  Expense,
} from '../../types/finance';
import { getLocalPinHash, setLocalPinHash } from '../../utils/pinAuth';
import type { StorageAdapter } from './types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export class SupabaseSchemaError extends Error {
  readonly code: string;
  constructor(message: string, code = 'SUPABASE_SCHEMA_MISSING') {
    super(message);
    this.name = 'SupabaseSchemaError';
    this.code = code;
  }
}

/**
 * Supabase REST storage adapter (compatible with both sb_publishable_... and JWT anon keys).
 */
export class SupabaseStorageAdapter implements StorageAdapter {
  readonly kind = 'supabase' as const;
  private readonly url: string;
  private readonly anonKey: string;
  private knownExpenseIds = new Set<string>();
  private knownAdvanceIds = new Set<string>();

  constructor(config: SupabaseConfig) {
    this.url = config.url.replace(/\/+$/, '');
    this.anonKey = config.anonKey;
  }

  private headers(prefer?: string): Record<string, string> {
    const base: Record<string, string> = {
      apikey: this.anonKey,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    };
    // Only attach Bearer header for classic JWT keys (sb_publishable_ keys are not JWTs)
    if (this.anonKey.startsWith('eyJ')) {
      base.Authorization = `Bearer ${this.anonKey}`;
    }
    return base;
  }

  private async assertOk(res: Response, tableName: string): Promise<void> {
    if (res.ok) return;
    let bodyText = '';
    try {
      bodyText = await res.text();
    } catch {
      bodyText = '';
    }

    if (
      res.status === 404 ||
      bodyText.includes('PGRST205') ||
      bodyText.includes('PGRST204') ||
      bodyText.includes('Could not find the table') ||
      bodyText.includes('Could not find the')
    ) {
      throw new SupabaseSchemaError(
        `Supabase 資料表或欄位 (${tableName}) 尚未更新，請於 Supabase SQL Editor 執行最新 schema.sql。`,
        'PGRST205'
      );
    }

    if (res.status === 401 || res.status === 403 || bodyText.includes('42501')) {
      throw new SupabaseSchemaError(
        `Supabase 權限或 RLS 政策未開放 (${tableName})，請確認已執行 schema.sql 中的 RLS Policy。`,
        'RLS_DENIED'
      );
    }

    throw new Error(`Supabase error (${res.status}) on ${tableName}: ${bodyText}`);
  }

  async loadState(): Promise<AppDataState> {
    const [expRes, advRes, setRes] = await Promise.all([
      fetch(`${this.url}/rest/v1/expenses?select=*&order=created_at.desc`, {
        headers: this.headers(),
      }),
      fetch(`${this.url}/rest/v1/advances?select=*&order=created_at.desc`, {
        headers: this.headers(),
      }),
      fetch(`${this.url}/rest/v1/app_settings?select=*&limit=1`, {
        headers: this.headers(),
      }),
    ]);

    await this.assertOk(expRes, 'expenses');
    await this.assertOk(advRes, 'advances');
    await this.assertOk(setRes, 'app_settings');

    const expRows = (await expRes.json()) as Array<Record<string, unknown>>;
    const advRows = (await advRes.json()) as Array<Record<string, unknown>>;
    const setRows = (await setRes.json()) as Array<Record<string, unknown>>;

    const expenses: Expense[] = expRows.map((r) => ({
      id: String(r.id),
      amountHkd: Number(r.amount_hkd),
      originalAmount:
        r.original_amount != null ? Number(r.original_amount) : undefined,
      originalCurrency: r.original_currency as Expense['originalCurrency'],
      fxRateToHkd:
        r.fx_rate_to_hkd != null ? Number(r.fx_rate_to_hkd) : undefined,
      category: r.category as Expense['category'],
      paymentMethod: r.payment_method as Expense['paymentMethod'],
      note: String(r.note ?? ''),
      createdAt: String(r.created_at),
      source: (r.source as Expense['source']) ?? 'manual',
      status:
        r.status === 'pending_confirmation'
          ? 'pending_confirmation'
          : 'confirmed',
      linkedAdvanceId: r.linked_advance_id
        ? String(r.linked_advance_id)
        : undefined,
    }));

    const advances: Advance[] = advRows.map((r) => ({
      id: String(r.id),
      personName: String(r.person_name),
      amountHkd: Number(r.amount_hkd),
      reason: String(r.reason ?? ''),
      date: String(r.date),
      createdAt: String(r.created_at),
      status: r.status === 'settled' ? 'settled' : 'pending',
      settledAt: r.settled_at ? String(r.settled_at) : undefined,
      settledBy: (r.settled_by as Advance['settledBy']) ?? undefined,
      linkedExpenseId: r.linked_expense_id
        ? String(r.linked_expense_id)
        : undefined,
    }));

    this.knownExpenseIds = new Set(expenses.map((e) => e.id));
    this.knownAdvanceIds = new Set(advances.map((a) => a.id));

    const firstSetting = setRows[0];
    const remotePinHash =
      typeof firstSetting?.pin_hash === 'string' && firstSetting.pin_hash
        ? firstSetting.pin_hash
        : undefined;
    const localPinHash = getLocalPinHash() ?? undefined;
    const effectivePinHash = remotePinHash ?? localPinHash;

    if (remotePinHash) {
      setLocalPinHash(remotePinHash);
    }

    const settings: AppSettings = {
      monthlyBudgetHkd:
        firstSetting?.monthly_budget_hkd != null
          ? Number(firstSetting.monthly_budget_hkd)
          : DEFAULT_MONTHLY_BUDGET_HKD,
      pinHash: effectivePinHash,
    };

    return { expenses, advances, settings };
  }

  async saveExpenses(expenses: Expense[]): Promise<void> {
    const nextIds = new Set(expenses.map((e) => e.id));
    const removedIds = [...this.knownExpenseIds].filter((id) => !nextIds.has(id));

    if (expenses.length > 0) {
      const payload = expenses.map((e) => ({
        id: e.id,
        amount_hkd: e.amountHkd,
        original_amount: e.originalAmount ?? null,
        original_currency: e.originalCurrency ?? null,
        fx_rate_to_hkd: e.fxRateToHkd ?? null,
        category: e.category,
        payment_method: e.paymentMethod,
        note: e.note,
        created_at: e.createdAt,
        source: e.source ?? 'manual',
        status: e.status ?? 'confirmed',
        linked_advance_id: e.linkedAdvanceId ?? null,
      }));

      const res = await fetch(`${this.url}/rest/v1/expenses`, {
        method: 'POST',
        headers: this.headers('resolution=merge-duplicates'),
        body: JSON.stringify(payload),
      });
      await this.assertOk(res, 'expenses');
    }

    if (removedIds.length > 0) {
      const inList = removedIds.map((id) => encodeURIComponent(id)).join(',');
      const delRes = await fetch(
        `${this.url}/rest/v1/expenses?id=in.(${inList})`,
        {
          method: 'DELETE',
          headers: this.headers(),
        }
      );
      await this.assertOk(delRes, 'expenses');
    }

    this.knownExpenseIds = nextIds;
  }

  async saveAdvances(advances: Advance[]): Promise<void> {
    const nextIds = new Set(advances.map((a) => a.id));
    const removedIds = [...this.knownAdvanceIds].filter((id) => !nextIds.has(id));

    if (advances.length > 0) {
      const payload = advances.map((a) => ({
        id: a.id,
        person_name: a.personName,
        amount_hkd: a.amountHkd,
        reason: a.reason,
        date: a.date,
        created_at: a.createdAt,
        status: a.status,
        settled_at: a.settledAt ?? null,
        settled_by: a.settledBy ?? null,
        linked_expense_id: a.linkedExpenseId ?? null,
      }));

      const res = await fetch(`${this.url}/rest/v1/advances`, {
        method: 'POST',
        headers: this.headers('resolution=merge-duplicates'),
        body: JSON.stringify(payload),
      });
      await this.assertOk(res, 'advances');
    }

    if (removedIds.length > 0) {
      const inList = removedIds.map((id) => encodeURIComponent(id)).join(',');
      const delRes = await fetch(
        `${this.url}/rest/v1/advances?id=in.(${inList})`,
        {
          method: 'DELETE',
          headers: this.headers(),
        }
      );
      await this.assertOk(delRes, 'advances');
    }

    this.knownAdvanceIds = nextIds;
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    if (settings.pinHash) {
      setLocalPinHash(settings.pinHash);
    }

    const res = await fetch(`${this.url}/rest/v1/app_settings`, {
      method: 'POST',
      headers: this.headers('resolution=merge-duplicates'),
      body: JSON.stringify([
        {
          id: 'default',
          monthly_budget_hkd: settings.monthlyBudgetHkd,
          pin_hash: settings.pinHash ?? getLocalPinHash() ?? null,
          updated_at: new Date().toISOString(),
        },
      ]),
    });
    await this.assertOk(res, 'app_settings');
  }

  async clearAll(): Promise<AppDataState> {
    const [expDel, advDel] = await Promise.all([
      fetch(`${this.url}/rest/v1/expenses?id=neq.__none__`, {
        method: 'DELETE',
        headers: this.headers(),
      }),
      fetch(`${this.url}/rest/v1/advances?id=neq.__none__`, {
        method: 'DELETE',
        headers: this.headers(),
      }),
    ]);

    await this.assertOk(expDel, 'expenses');
    await this.assertOk(advDel, 'advances');

    this.knownExpenseIds.clear();
    this.knownAdvanceIds.clear();

    const pinHash = getLocalPinHash() ?? undefined;
    return {
      expenses: [],
      advances: [],
      settings: { monthlyBudgetHkd: DEFAULT_MONTHLY_BUDGET_HKD, pinHash },
    };
  }

  async resetDemoData(): Promise<AppDataState> {
    await this.clearAll();
    const demo = createDemoState();
    const pinHash = getLocalPinHash() ?? undefined;
    demo.settings.pinHash = pinHash;
    await Promise.all([
      this.saveExpenses(demo.expenses),
      this.saveAdvances(demo.advances),
      this.saveSettings(demo.settings),
    ]);
    return demo;
  }
}
