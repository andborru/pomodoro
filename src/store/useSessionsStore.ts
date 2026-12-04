import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { format } from 'date-fns';
import { storage } from '../lib/storage';
import { toSessionDto } from '../lib/api';
import { enqueue } from '../lib/outbox';
import type { FocusSession } from '../types';

export interface SessionInput {
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  taskId?: string;
  id?: string;
}

interface SessionsState {
  sessions: FocusSession[];
  add: (input: SessionInput) => FocusSession;
  update: (id: string, patch: Partial<Omit<FocusSession, 'id'>>) => void;
  remove: (id: string) => void;
  importSessions: (incoming: FocusSession[], mode: 'merge' | 'replace') => { added: number; skipped: number };
  clearAll: () => void;
}

/** Normaliserer én økt og beregner lokal datonøkkel. */
function normalize(input: SessionInput & { id?: string }): FocusSession {
  const durationSeconds = Math.max(1, Math.round(input.durationSeconds));
  const startedAt = Math.round(input.startedAt);
  const endedAt = Math.max(Math.round(input.endedAt), startedAt + durationSeconds * 1000);
  return {
    id: input.id ?? crypto.randomUUID(),
    date: format(startedAt, 'yyyy-MM-dd'),
    startedAt,
    endedAt,
    durationSeconds,
    taskId: input.taskId,
    type: 'focus',
  };
}

export const useSessionsStore = create<SessionsState>()(
  persist(
    (set, get) => ({
      sessions: [],

      add: (input) => {
        const session = normalize(input);
        set((state) => ({ sessions: [...state.sessions, session] }));
        // Ferdige økter sendes idempotent via outboxen – trygt å sende flere ganger.
        enqueue({ key: `session-upsert:${session.id}`, kind: 'session-upsert', session: toSessionDto(session) });
        return session;
      },

      update: (id, patch) => {
        set((state) => ({
          sessions: state.sessions.map((s) => {
            if (s.id !== id) return s;
            const merged = { ...s, ...patch } as FocusSession & SessionInput;
            return normalize(merged);
          }),
        }));
        const next = get().sessions.find((s) => s.id === id);
        if (next != null) {
          enqueue({ key: `session-upsert:${id}`, kind: 'session-upsert', session: toSessionDto(next) });
        }
      },

      remove: (id) => {
        set((state) => ({ sessions: state.sessions.filter((s) => s.id !== id) }));
        enqueue({ key: `session-delete:${id}`, kind: 'session-delete', id });
      },

      importSessions: (incoming, mode) => {
        const seen = new Set(get().sessions.map((s) => s.id));
        const valid: FocusSession[] = [];
        let skipped = 0;
        for (const raw of incoming) {
          if (seen.has(raw.id)) {
            skipped++;
            continue;
          }
          seen.add(raw.id);
          valid.push(raw);
        }
        if (mode === 'replace') {
          // Erstatt-modus: eksisterende økter som ikke er i filen slettes på serveren.
          const keep = new Set(valid.map((s) => s.id));
          for (const old of get().sessions) {
            if (!keep.has(old.id)) {
              enqueue({ key: `session-delete:${old.id}`, kind: 'session-delete', id: old.id });
            }
          }
        }
        for (const session of valid) {
          enqueue({ key: `session-upsert:${session.id}`, kind: 'session-upsert', session: toSessionDto(session) });
        }
        set((state) => ({
          sessions: mode === 'replace' ? valid : [...state.sessions, ...valid],
        }));
        return { added: valid.length, skipped };
      },

      clearAll: () => {
        for (const session of get().sessions) {
          enqueue({ key: `session-delete:${session.id}`, kind: 'session-delete', id: session.id });
        }
        set({ sessions: [] });
      },
    }),
    {
      name: 'focusly:sessions',
      storage: createJSONStorage(() => storage),
    },
  ),
);
