import type { Advance, AppDataState, AppSettings, Expense } from '../../types/finance';

export interface StorageAdapter {
  readonly kind: 'localStorage' | 'supabase';
  loadState(): Promise<AppDataState>;
  saveExpenses(expenses: Expense[]): Promise<void>;
  saveAdvances(advances: Advance[]): Promise<void>;
  saveSettings(settings: AppSettings): Promise<void>;
  clearAll(): Promise<AppDataState>;
  resetDemoData(): Promise<AppDataState>;
}
