import type {
  AppDataState,
  CategoryId,
  PaymentMethodId,
  TravelCurrency,
} from '../types/finance';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  accentClass: string;
  bgClass: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'dining',
    label: '餐飲',
    accentClass: 'text-amber-400',
    bgClass: 'bg-amber-500/15 border-amber-500/30',
  },
  {
    id: 'transport',
    label: '交通',
    accentClass: 'text-sky-400',
    bgClass: 'bg-sky-500/15 border-sky-500/30',
  },
  {
    id: 'shopping',
    label: '購物',
    accentClass: 'text-violet-400',
    bgClass: 'bg-violet-500/15 border-violet-500/30',
  },
  {
    id: 'entertainment',
    label: '娛樂',
    accentClass: 'text-rose-400',
    bgClass: 'bg-rose-500/15 border-rose-500/30',
  },
  {
    id: 'coffee',
    label: '咖啡/飲品',
    accentClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/15 border-emerald-500/30',
  },
  {
    id: 'travel',
    label: '旅行',
    accentClass: 'text-cyan-300',
    bgClass: 'bg-cyan-500/15 border-cyan-500/30',
  },
];

export interface PaymentMethodMeta {
  id: PaymentMethodId;
  label: string;
  badgeClass: string;
}

export const PAYMENT_METHODS: PaymentMethodMeta[] = [
  {
    id: 'cash',
    label: '現金',
    badgeClass: 'bg-slate-700/60 text-slate-200 border-slate-600/50',
  },
  {
    id: 'credit_card',
    label: '信用卡',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  {
    id: 'octopus',
    label: '八達通',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  },
  {
    id: 'payme',
    label: 'PayMe',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
];

export interface CurrencyMeta {
  code: Exclude<TravelCurrency, 'HKD'>;
  label: string;
  symbol: string;
  fallbackRateToHkd: number; // 1 unit of foreign currency in HKD
}

export const TRAVEL_CURRENCIES: CurrencyMeta[] = [
  { code: 'JPY', label: '日圓', symbol: '¥', fallbackRateToHkd: 0.052 },
  { code: 'KRW', label: '韓圜', symbol: '₩', fallbackRateToHkd: 0.0056 },
  { code: 'TWD', label: '台幣', symbol: 'NT$', fallbackRateToHkd: 0.24 },
  { code: 'THB', label: '泰銖', symbol: '฿', fallbackRateToHkd: 0.23 },
  { code: 'USD', label: '美金', symbol: 'US$', fallbackRateToHkd: 7.78 },
];

export const DEFAULT_MONTHLY_BUDGET_HKD = 10000;

export function getCategoryMeta(id: CategoryId): CategoryMeta {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}

export function getPaymentMeta(id: PaymentMethodId): PaymentMethodMeta {
  return PAYMENT_METHODS.find((p) => p.id === id) ?? PAYMENT_METHODS[0];
}

export function getCurrencyMeta(code: Exclude<TravelCurrency, 'HKD'>): CurrencyMeta {
  return TRAVEL_CURRENCIES.find((c) => c.code === code) ?? TRAVEL_CURRENCIES[0];
}

export function createDemoState(): AppDataState {
  const now = new Date();
  const todayIso = now.toISOString();
  const todayDate = todayIso.slice(0, 10);

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayIso = yesterday.toISOString();
  const yesterdayDate = yesterdayIso.slice(0, 10);

  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  const twoDaysAgoIso = twoDaysAgo.toISOString();
  const twoDaysAgoDate = twoDaysAgoIso.slice(0, 10);

  return {
    settings: {
      monthlyBudgetHkd: DEFAULT_MONTHLY_BUDGET_HKD,
    },
    expenses: [
      {
        id: 'exp-demo-1',
        amountHkd: 48,
        category: 'coffee',
        paymentMethod: 'octopus',
        note: 'NOC Coffee 凍美式',
        createdAt: todayIso,
        source: 'manual',
      },
      {
        id: 'exp-demo-2',
        amountHkd: 164,
        category: 'dining',
        paymentMethod: 'payme',
        note: '壽司郎午市（同 Jason 分單）',
        createdAt: todayIso,
        source: 'manual',
        linkedAdvanceId: 'adv-demo-1',
      },
      {
        id: 'exp-demo-3',
        amountHkd: 234,
        originalAmount: 4500,
        originalCurrency: 'JPY',
        fxRateToHkd: 0.052,
        category: 'travel',
        paymentMethod: 'credit_card',
        note: '東京地鐵 + Lawson 零食',
        createdAt: yesterdayIso,
        source: 'manual',
      },
      {
        id: 'exp-demo-4',
        amountHkd: 18.6,
        category: 'transport',
        paymentMethod: 'octopus',
        note: '港鐵 中環 → 銅鑼灣',
        createdAt: twoDaysAgoIso,
        source: 'manual',
      },
    ],
    advances: [
      {
        id: 'adv-demo-1',
        personName: 'Jason',
        amountHkd: 82,
        reason: '壽司郎午市 AA',
        date: todayDate,
        createdAt: todayIso,
        status: 'pending',
        linkedExpenseId: 'exp-demo-2',
      },
      {
        id: 'adv-demo-2',
        personName: 'Wing',
        amountHkd: 240,
        reason: '銅鑼灣居酒屋訂位按金',
        date: yesterdayDate,
        createdAt: yesterdayIso,
        status: 'pending',
      },
      {
        id: 'adv-demo-3',
        personName: 'Kevin',
        amountHkd: 150,
        reason: '戲飛 + 爆谷',
        date: twoDaysAgoDate,
        createdAt: twoDaysAgoIso,
        status: 'settled',
        settledAt: yesterdayIso,
        settledBy: 'manual',
      },
    ],
  };
}

export const WEBHOOK_TEST_PRESETS = [
  {
    id: 'payme-in-wing',
    label: 'PayMe 收款（抵銷 Wing $240）',
    text: 'PayMe from HSBC: You have received HK$240.00 from Wing Chan. Note: 銅鑼灣居酒屋訂位按金.',
  },
  {
    id: 'payme-in-jason',
    label: 'PayMe 收款（抵銷 Jason $82）',
    text: '你已收到來自 Jason 的 PayMe 付款 HK$82.00（備註：壽司郎 AA）。',
  },
  {
    id: 'payme-out',
    label: 'PayMe 付款（譚仔 $68）',
    text: 'PayMe: You paid HK$68.00 to 譚仔三哥米線 via PayMe. Reference: 凍檸茶加底.',
  },
  {
    id: 'hsbc-cc',
    label: 'HSBC 信用卡簽賬（Donki $328）',
    text: 'HSBC HK: Your Visa Signature card ending 8821 was charged HKD 328.00 at DON DON DONKI Causeway Bay on 09/12.',
  },
  {
    id: 'online-cc-pending',
    label: '網上信用卡電郵（待確認 HKTVmall $295）',
    text: 'Dear Customer, your HSBC Visa Card ending 8821 was used for an online transaction of HKD 295.00 at HKTVmall on 29/12.',
  },
  {
    id: 'octopus',
    label: '八達通扣款（港鐵 $14.5）',
    text: '八達通手機通知：已扣款 HK$14.50，商戶：港鐵 MTR，餘額 HK$215.50。',
  },
  {
    id: 'iphone-applepay',
    label: 'iPhone Apple Pay 捷徑 JSON',
    text: JSON.stringify(
      {
        amount: 120,
        merchant: 'Starbucks',
        payment_method: '信用卡',
      },
      null,
      2
    ),
  },
];
