/**
 * Lagringslag for Focusly.
 *
 * Alt som lagres går gjennom dette laget, slik at det er lett å bytte til en
 * backend senere: implementer `KeyValueStorage` (f.eks. mot IndexedDB eller et
 * REST-API) og bytt ut `storage` nedenfor – ingen annen kode trenger å endres.
 */

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements KeyValueStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

function pickDefaultStorage(): KeyValueStorage {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__focusly_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return localStorage;
    }
  } catch {
    // Privat modus e.l. – fall tilbake til minne.
  }
  return new MemoryStorage();
}

/** Aktiv lagring. Bytt denne linjen for å bytte backend. */
export const storage: KeyValueStorage = pickDefaultStorage();

export function readJSON<T>(key: string, fallback: T): T {
  const raw = storage.getItem(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Lagring full (kvote) – ignorer stille.
  }
}
