/**
 * Outbox: vedvarende kø av utestående mutasjoner mot API-et.
 *
 * Alle skrivinger i appen (oppgaver, innstillinger, økter) legges i køen og
 * sendes så snart serveren er innen rekkevidde. Hver oppføring er idempotent
 * (upsert/sletting på fast id), så det er trygg å sende på nytt. Nyeste
 * oppføring per nøkkel vinner – gammel oppføring med samme nøkkel erstattes.
 *
 * Lagres i localStorage under «focusly:outbox».
 */

import type { FocusSessionDto, SettingsPatchDto, TaskDto } from '../../shared/schemas.js';
import { api, ApiError } from './api';
import { queryClient } from './queryClient';
import { storage } from './storage';

const OUTBOX_KEY = 'focusly:outbox';

export type OutboxOp =
  | { key: string; kind: 'task-upsert'; task: TaskDto }
  | { key: string; kind: 'task-delete'; id: string }
  | { key: string; kind: 'task-reorder'; ids: string[] }
  | { key: string; kind: 'settings-put'; settings: SettingsPatchDto }
  | { key: string; kind: 'session-upsert'; session: FocusSessionDto }
  | { key: string; kind: 'session-delete'; id: string };

function load(): OutboxOp[] {
  try {
    const raw = storage.getItem(OUTBOX_KEY);
    if (raw == null) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OutboxOp[]) : [];
  } catch {
    return [];
  }
}

function persist(ops: OutboxOp[]): void {
  try {
    storage.setItem(OUTBOX_KEY, JSON.stringify(ops));
  } catch {
    // Lokal lagring utilgjengelig (privat modus e.l.) – køen lever i minnet.
  }
}

/** Legger en operasjon i køen; erstatter eventuell eldre med samme nøkkel. */
export function enqueue(op: OutboxOp): void {
  const ops = load().filter((existing) => existing.key !== op.key);
  ops.push(op);
  persist(ops);
  scheduleFlush();
}

/** Alle utestående operasjoner (eldste først). */
export function pendingOps(): OutboxOp[] {
  return load();
}

/** Tømmer køen (brukes ved utlogging/kontosletting). */
export function clearOutbox(): void {
  storage.removeItem(OUTBOX_KEY);
}

async function runOp(op: OutboxOp): Promise<void> {
  switch (op.kind) {
    case 'task-upsert':
      await api.upsertTask(op.task);
      break;
    case 'task-delete':
      await api.deleteTask(op.id);
      break;
    case 'task-reorder':
      await api.reorderTasks(op.ids);
      break;
    case 'settings-put':
      await api.putSettings(op.settings);
      break;
    case 'session-upsert':
      await api.upsertSession(op.session);
      break;
    case 'session-delete':
      await api.deleteSession(op.id);
      break;
  }
}

let flushing = false;
let flushAgain = false;

/**
 * Sender så mange oppføringene som mulig, i rekkefølge.
 * Stoppes av nettverksfeil, rate-limit eller utløpt sesjon – resten blir liggende.
 * Oppføringer som serveren avviser permanent (4xx) kastes.
 */
export async function flushOutbox(): Promise<void> {
  if (flushing) {
    flushAgain = true;
    return;
  }
  flushing = true;
  try {
    let touchedServerData = false;
    for (;;) {
      const ops = load();
      const op = ops[0];
      if (op == null) break;
      try {
        await runOp(op);
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.isRetryable || error.isAuthError) break; // prøv senere
          // Permanent avvist (f.eks. ugyldig data eller id tilhører en annen
          // konto) – kast oppføringen og fortsett med resten.
          console.warn('[outbox] dropper operasjon:', op.kind, error.code);
        } else {
          console.warn('[outbox] uventet feil, prøver igjen senere:', error);
          break;
        }
      }
      persist(load().slice(1));
      touchedServerData = touchedServerData || op.kind.startsWith('task') || op.kind.startsWith('session');
    }
    if (touchedServerData) {
      // Statistikken på serveren kan ha endret seg – hent på nytt.
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
    }
  } finally {
    flushing = false;
    if (flushAgain) {
      flushAgain = false;
      void flushOutbox();
    }
  }
}

let scheduled = false;

/** Debounce-titt på køen rett etter en ny oppføring. */
function scheduleFlush(): void {
  if (scheduled || typeof window === 'undefined') return;
  scheduled = true;
  window.setTimeout(
    () => {
      scheduled = false;
      void flushOutbox();
    },
    250,
  );
}

if (typeof window !== 'undefined') {
  // Prøv igjen når nettet kommer tilbake, og med jevne mellomrom.
  window.addEventListener('online', () => void flushOutbox());
  window.setInterval(() => {
    if (load().length > 0) void flushOutbox();
  }, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && load().length > 0) void flushOutbox();
  });
}
