const LOCAL_PIN_KEY = 'expense_ticker_pin_hash_v1';

export async function hashPin(pin: string): Promise<string> {
  const salted = `expense-ticker-hk:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(salted);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback for non-HTTPS contexts without WebCrypto
  let hash = 2166136261;
  for (let i = 0; i < salted.length; i++) {
    hash ^= salted.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}

export function getLocalPinHash(): string | null {
  try {
    return localStorage.getItem(LOCAL_PIN_KEY);
  } catch {
    return null;
  }
}

export function setLocalPinHash(pinHash: string): void {
  try {
    localStorage.setItem(LOCAL_PIN_KEY, pinHash);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalPinHash(): void {
  try {
    localStorage.removeItem(LOCAL_PIN_KEY);
  } catch {
    // Ignore storage quota errors
  }
}
