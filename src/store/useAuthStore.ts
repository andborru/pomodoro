/**
 * Autentiseringstilstand: passordløs e-postinnlogging med engangskode.
 *
 * Appen starter alltid i «checking» – AuthGate kaller init() som sjekker om
 * sesjonscookien fortsatt er gyldig (og hydrerer butikkene fra serveren).
 */

import { create } from 'zustand';
import type { UserDto } from '../../shared/schemas.js';
import { api, ApiError, setUnauthenticatedHandler } from '../lib/api';
import { flushOutbox } from '../lib/outbox';
import { hydrateAll, resetLocalData } from '../lib/sync';

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated' | 'offline';

interface AuthState {
  status: AuthStatus;
  user: UserDto | null;
  /** Sjekker sesjonscookien og hydrerer data. Kjøres én gang ved oppstart. */
  init: () => Promise<void>;
  /** Verifiserer engangskode og logger inn. Kaster ApiError til innloggingssiden. */
  login: (email: string, code: string) => Promise<void>;
  /** Logger ut og nullstiller alle lokale spor. */
  logout: () => Promise<void>;
  /** Sletter kontoen (GDPR) og nullstiller. */
  deleteAccount: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'checking',
  user: null,

  init: async () => {
    try {
      const user = await hydrateAll();
      set({ status: 'authenticated', user });
    } catch (error) {
      if (error instanceof ApiError && error.isAuthError) {
        set({ status: 'unauthenticated', user: null });
      } else {
        // Serveren kan ikke nås (offline/ikke startet) – la brukeren prøve igjen.
        set({ status: 'offline', user: null });
      }
    }
  },

  login: async (email, code) => {
    const { user } = await api.verifyCode(email, code);
    const hydrated = await hydrateAll();
    set({ status: 'authenticated', user: hydrated ?? user });
  },

  logout: async () => {
    try {
      // Best-effort: tøm outboxen før sesjonen dør, slik at siste endringer når frem.
      await flushOutbox();
      await api.logout();
    } catch {
      // Utlogging skal alltid lykkes lokalt, selv uten nett.
    }
    resetLocalData();
    set({ status: 'unauthenticated', user: null });
  },

  deleteAccount: async () => {
    try {
      await api.deleteAccount();
    } catch {
      // Kontoen skal forsvinne lokalt uansett.
    }
    resetLocalData();
    set({ status: 'unauthenticated', user: null });
  },
}));

/** Reagerer på 401 fra ethvert API-kall (utløpt sesjon under bruk). */
setUnauthenticatedHandler(() => {
  const { status } = useAuthStore.getState();
  if (status === 'authenticated') {
    useAuthStore.setState({ status: 'unauthenticated', user: null });
  }
});
