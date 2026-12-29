export type CategoryId =
  | 'dining'
  | 'transport'
  | 'shopping'
  | 'entertainment'
  | 'coffee'
  | 'travel';

export type PaymentMethodId = 'cash' | 'credit_card' | 'octopus' | 'payme';

export type TravelCurrency = 'HKD' | 'JPY' | 'KRW' | 'TWD' | 'THB' | 'USD';

export interface Expense {
  id: string;
  amountHkd: number;
  originalAmount?: number;
  originalCurrency?: Exclude<TravelCurrency, 'HKD'>;
  fxRateToHkd?: number;
  category: CategoryId;
  paymentMethod: PaymentMethodId;
  note: string;
  createdAt: string; // ISO string
  source?: 'manual' | 'webhook';
  status?: 'confirmed' | 'pending_confirmation';
  linkedAdvanceId?: string;
}

export interface Advance {
  id: string;
  personName: string;
  amountHkd: number;
  reason: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  status: 'pending' | 'settled';
  settledAt?: string;
  settledBy?: 'manual' | 'webhook';
  linkedExpenseId?: string;
}

export interface AppSettings {
  monthlyBudgetHkd: number;
  pinHash?: string;
  geminiApiKey?: string;
  webhookSecret?: string;
}

export interface AppDataState {
  expenses: Expense[];
  advances: Advance[];
  settings: AppSettings;
}

export interface ParsedWebhookTransaction {
  kind:
    | 'expense'
    | 'pending_expense'
    | 'income_settlement'
    | 'transfer_ignored'
    | 'unknown';
  amountHkd: number | null;
  paymentMethod: PaymentMethodId;
  category: CategoryId;
  merchantOrNote: string;
  personName: string | null;
  confidence: number;
  parserUsed: 'gemini' | 'regex' | 'structured';
  rawText: string;
  explanation: string;
}
