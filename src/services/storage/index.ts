import { LocalStorageAdapter } from './localStorageAdapter';
import { SupabaseStorageAdapter } from './supabaseAdapter';
import type { StorageAdapter } from './types';

export type { StorageAdapter } from './types';

export function getStorageAdapter(): StorageAdapter {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
    | string
    | undefined;

  if (supabaseUrl && supabaseAnonKey) {
    return new SupabaseStorageAdapter({
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    });
  }

  return new LocalStorageAdapter();
}
