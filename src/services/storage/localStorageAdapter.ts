import { createDemoState, DEFAULT_MONTHLY_BUDGET_HKD } from '../../constants/finance';
import type { Advance, AppDataState, AppSettings, Expense } from '../../types/finance';
import type { StorageAdapter } from './types';

const STORAGE_KEYS = {
  expenses: 'expense_ticker_expenses_v1',
  advances: 'expense_ticker_advances_v1',
  settings: 'expense_ticker_settings_v1',
  initialized: 'expense_ticker_initialized_v1',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly kind = 'localStorage' as const;

  async loadState(): Promise<AppDataState> {
    const initialized = localStorage.getItem(STORAGE_KEYS.initialized);
    if (!initialized) {
      const demo = createDemoState();
      safeWriteJson(STORAGE_KEYS.expenses, demo.expenses);
      safeWriteJson(STORAGE_KEYS.advances, demo.advances);
      safeWriteJson(STORAGE_KEYS.settings, demo.settings);
      localStorage.setItem(STORAGE_KEYS.initialized, '1');
      return demo;
    }

    const expenses = safeReadJson<Expense[]>(STORAGE_KEYS.expenses, []);
    const advances = safeReadJson<Advance[]>(STORAGE_KEYS.advances, []);
    const settings = safeReadJson<AppSettings>(STORAGE_KEYS.settings, {
      monthlyBudgetHkd: DEFAULT_MONTHLY_BUDGET_HKD,
    });

    return {
      expenses: Array.isArray(expenses) ? expenses : [],
      advances: Array.isArray(advances) ? advances : [],
      settings: {
        monthlyBudgetHkd:
          typeof settings?.monthlyBudgetHkd === 'number' &&
          settings.monthlyBudgetHkd >= 0
            ? settings.monthlyBudgetHkd
            : DEFAULT_MONTHLY_BUDGET_HKD,
        geminiApiKey: settings?.geminiApiKey,
        webhookSecret: settings?.webhookSecret,
      },
    };
  }

  async saveExpenses(expenses: Expense[]): Promise<void> {
    safeWriteJson(STORAGE_KEYS.expenses, expenses);
  }

  async saveAdvances(advances: Advance[]): Promise<void> {
    safeWriteJson(STORAGE_KEYS.advances, advances);
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    safeWriteJson(STORAGE_KEYS.settings, settings);
  }

  async clearAll(): Promise<AppDataState> {
    const empty: AppDataState = {
      expenses: [],
      advances: [],
      settings: { monthlyBudgetHkd: DEFAULT_MONTHLY_BUDGET_HKD },
    };
    safeWriteJson(STORAGE_KEYS.expenses, empty.expenses);
    safeWriteJson(STORAGE_KEYS.advances, empty.advances);
    safeWriteJson(STORAGE_KEYS.settings, empty.settings);
    localStorage.setItem(STORAGE_KEYS.initialized, '1');
    return empty;
  }

  async resetDemoData(): Promise<AppDataState> {
    const demo = createDemoState();
    safeWriteJson(STORAGE_KEYS.expenses, demo.expenses);
    safeWriteJson(STORAGE_KEYS.advances, demo.advances);
    safeWriteJson(STORAGE_KEYS.settings, demo.settings);
    localStorage.setItem(STORAGE_KEYS.initialized, '1');
    return demo;
  }
}
