import { getCurrencyMeta, TRAVEL_CURRENCIES } from '../constants/finance';
import type { TravelCurrency } from '../types/finance';

const FX_CACHE_KEY = 'expense_ticker_fx_cache_v1';
const FX_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface CachedFxRates {
  updatedAt: number;
  // Value represents: 1 HKD = X foreign currency
  ratesFromHkd: Record<string, number>;
}

export interface FxQuote {
  currency: Exclude<TravelCurrency, 'HKD'>;
  rateToHkd: number; // 1 unit of foreign currency = rateToHkd HKD
  hkdAmount: number;
  source: 'live' | 'cached' | 'fallback';
  updatedAt?: string;
}

function readCache(): CachedFxRates | null {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedFxRates;
    if (!parsed?.ratesFromHkd || typeof parsed.updatedAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(data: CachedFxRates): void {
  try {
    localStorage.setItem(FX_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

export async function fetchHkdRates(forceRefresh = false): Promise<{
  ratesFromHkd: Record<string, number>;
  source: 'live' | 'cached' | 'fallback';
  updatedAt?: string;
}> {
  const cached = readCache();
  const isFresh = cached && Date.now() - cached.updatedAt < FX_TTL_MS;

  if (cached && isFresh && !forceRefresh) {
    return {
      ratesFromHkd: cached.ratesFromHkd,
      source: 'cached',
      updatedAt: new Date(cached.updatedAt).toISOString(),
    };
  }

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/HKD');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (json.result === 'success' && json.rates) {
      const filtered: Record<string, number> = {};
      for (const cur of TRAVEL_CURRENCIES) {
        if (typeof json.rates[cur.code] === 'number' && json.rates[cur.code] > 0) {
          filtered[cur.code] = json.rates[cur.code];
        }
      }
      const nextCache: CachedFxRates = {
        updatedAt: Date.now(),
        ratesFromHkd: filtered,
      };
      writeCache(nextCache);
      return {
        ratesFromHkd: filtered,
        source: 'live',
        updatedAt: new Date(nextCache.updatedAt).toISOString(),
      };
    }
    throw new Error('Unexpected FX payload');
  } catch {
    if (cached) {
      return {
        ratesFromHkd: cached.ratesFromHkd,
        source: 'cached',
        updatedAt: new Date(cached.updatedAt).toISOString(),
      };
    }
    const fallback: Record<string, number> = {};
    for (const cur of TRAVEL_CURRENCIES) {
      fallback[cur.code] = 1 / cur.fallbackRateToHkd;
    }
    return {
      ratesFromHkd: fallback,
      source: 'fallback',
    };
  }
}

export function convertToHkd(
  foreignAmount: number,
  currency: Exclude<TravelCurrency, 'HKD'>,
  ratesFromHkd: Record<string, number> | null,
  source: 'live' | 'cached' | 'fallback' = 'fallback',
  updatedAt?: string
): FxQuote {
  const meta = getCurrencyMeta(currency);
  const perHkd = ratesFromHkd?.[currency];
  const rateToHkd =
    perHkd && perHkd > 0 ? 1 / perHkd : meta.fallbackRateToHkd;
  const hkdAmount = Math.round(foreignAmount * rateToHkd * 100) / 100;

  return {
    currency,
    rateToHkd,
    hkdAmount: Number.isFinite(hkdAmount) ? hkdAmount : 0,
    source,
    updatedAt,
  };
}
