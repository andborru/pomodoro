import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storage } from '../lib/storage';
import { ambientAudio } from '../lib/audio';
import { showNotification } from '../lib/notifications';
import {
  actualFocusSeconds,
  durationMsFor,
  MODE_LABELS,
  nextBreakMode,
  remainingMs,
} from '../lib/timer';
import type { Settings, TimerMode, TimerStatus } from '../types';
import { useSettingsStore } from './useSettingsStore';
import { useSessionsStore } from './useSessionsStore';
import { useTasksStore } from './useTasksStore';

/**
 * Timeren er bygget på tidsstempler, ikke intervalltelling:
 * `endsAt` er øyeblikket økten skal være ferdig, og gjenstående tid
 * beregnes som `endsAt - Date.now()`. Da blir tiden nøyaktig selv om
 * nettleseren strupel bakgrunnsfaner, og økter som fullføres mens
 * fanen er skjult, logges med riktig varighet.
 */
export interface TimerState {
  mode: TimerMode;
  status: TimerStatus;
  /** epoch ms for planlagt slutt (kun når status === 'running'). */
  endsAt: number | null;
  remainingMs: number;
  /** Planlagt lengde på økten (for progresjonssirkelen). */
  plannedMs: number;
  /** Fullførte fokusøkter siden forrige lange pause. */
  completedFocusSessions: number;
  /** Akkumulert faktisk fokustid i denne økten (ms, uten pauser). */
  focusMsAccum: number;
  /** Starttid for pågående løp (epoch ms) – null når pauset/inaktiv. */
  segmentStart: number | null;
  /** Når økten ble startet første gang (epoch ms). */
  sessionStart: number | null;

  start: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
  /** Kalles jevnly fra motoren: oppdaterer visning og fullfører økter. */
  tick: () => void;
  /** Fullfører økten (brukes internt av tick). */
  complete: () => void;
  /** Justerer gjenstående tid med ± minutter på en pågående økt. */
  adjustMinutes: (deltaMinutes: number) => void;
  setMode: (mode: TimerMode) => void;
  /** Synkroniserer en inaktiv timer mot oppdaterte varigheter. */
  syncIdle: () => void;
  /** Gjenopprett etter rehydrering (økt som ble ferdig mens siden var lukket). */
  recover: () => void;
  /** Nullstiller uten å logge fokustid (brukes ved utlogging). */
  discard: () => void;
}

function currentSettings(): Settings {
  return useSettingsStore.getState().settings;
}

interface Snapshot {
  mode: TimerMode;
  completedFocusSessions: number;
  plannedMs: number;
  remainingMs: number;
  focusMsAccum: number;
  segmentStart: number | null;
  sessionStart: number | null;
}

function idleSnapshot(mode: TimerMode, settings: Settings, completedFocusSessions: number): Snapshot {
  const planned = durationMsFor(mode, settings);
  return {
    mode,
    completedFocusSessions,
    plannedMs: planned,
    remainingMs: planned,
    focusMsAccum: 0,
    segmentStart: null,
    sessionStart: null,
  };
}

function runningSnapshot(mode: TimerMode, settings: Settings, completedFocusSessions: number, now: number): Snapshot {
  const planned = durationMsFor(mode, settings);
  return {
    mode,
    completedFocusSessions,
    plannedMs: planned,
    remainingMs: planned,
    focusMsAccum: 0,
    segmentStart: now,
    sessionStart: now,
  };
}

function setSnapshot(snapshot: Snapshot, status: TimerStatus, endsAt: number | null) {
  return { ...snapshot, status, endsAt };
}

/** Logger (delvis) fokustid fra en pågående/avsluttet økt. */
function logFocusTime(state: TimerState, endedAt: number): void {
  if (state.mode !== 'focus' || state.sessionStart == null) return;
  const seconds = actualFocusSeconds(state.focusMsAccum, state.segmentStart, endedAt);
  if (seconds < 1) return;
  const taskId = useTasksStore.getState().activeTaskId ?? undefined;
  useSessionsStore.getState().add({
    startedAt: state.sessionStart,
    endedAt,
    durationSeconds: seconds,
    taskId,
  });
}

function celebrate(mode: TimerMode, settings: Settings, minutes: number): void {
  if (settings.notificationsEnabled) {
    if (mode === 'focus') {
      showNotification('Fokusøkt fullført!', `${minutes} min fokus i boksen – god jobbet.`);
    } else {
      showNotification('Pausen er over', 'Klar for en ny fokusøkt?');
    }
  }
  ambientAudio.playChime();
}

export const useTimerStore = create<TimerState>()(
  persist(
    (set, get) => ({
      mode: 'focus',
      status: 'idle',
      endsAt: null,
      remainingMs: durationMsFor('focus', {
        focusMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
      }),
      plannedMs: durationMsFor('focus', {
        focusMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
      }),
      completedFocusSessions: 0,
      focusMsAccum: 0,
      segmentStart: null,
      sessionStart: null,

      start: () => {
        const state = get();
        if (state.status === 'running') return;
        ambientAudio.unlock();
        const settings = currentSettings();
        const now = Date.now();
        if (state.status === 'paused') {
          const left = remainingMs(state.remainingMs, 0) || 0;
          set({
            status: 'running',
            endsAt: now + left,
            segmentStart: now,
            remainingMs: left,
          });
        } else {
          set({
            ...setSnapshot(runningSnapshot(state.mode, settings, state.completedFocusSessions, now), 'running', now + durationMsFor(state.mode, settings)),
          });
        }
      },

      pause: () => {
        const state = get();
        if (state.status !== 'running' || state.endsAt == null) return;
        const now = Date.now();
        const left = remainingMs(state.endsAt, now);
        set({
          status: 'paused',
          endsAt: null,
          remainingMs: left,
          focusMsAccum: state.focusMsAccum + Math.max(0, now - (state.segmentStart ?? now)),
          segmentStart: null,
        });
      },

      reset: () => {
        const state = get();
        logFocusTime(state, Date.now());
        set({
          ...setSnapshot(idleSnapshot(state.mode, currentSettings(), state.completedFocusSessions), 'idle', null),
        });
      },

      skip: () => {
        const state = get();
        const settings = currentSettings();
        logFocusTime(state, Date.now());
        const next: TimerMode =
          state.mode === 'focus' ? nextBreakMode(state.completedFocusSessions, settings) : 'focus';
        set({
          ...setSnapshot(idleSnapshot(next, settings, state.completedFocusSessions), 'idle', null),
        });
      },

      tick: () => {
        const state = get();
        if (state.status !== 'running' || state.endsAt == null) return;
        const now = Date.now();
        if (now >= state.endsAt) {
          get().complete();
          return;
        }
        if (state.remainingMs !== state.endsAt - now) {
          set({ remainingMs: state.endsAt - now });
        }
      },

      complete: () => {
        const state = get();
        if (state.status !== 'running' || state.endsAt == null) return;
        const settings = currentSettings();
        // Bruker endsAt (ikke Date.now()) – loggen blir nøyaktig selv om
        // kallet kommer sent fordi fanen var i bakgrunnen.
        const endedAt = state.endsAt;

        if (state.mode === 'focus') {
          logFocusTime(state, endedAt);
          const completed = state.completedFocusSessions + 1;
          const minutes = Math.round(state.plannedMs / 60000);
          const next = nextBreakMode(completed, settings);
          celebrate('focus', settings, minutes);
          if (settings.autoStartBreaks) {
            set({
              ...setSnapshot(runningSnapshot(next, settings, completed, Date.now()), 'running', Date.now() + durationMsFor(next, settings)),
            });
          } else {
            set({ ...setSnapshot(idleSnapshot(next, settings, completed), 'idle', null) });
          }
        } else {
          celebrate(state.mode, settings, Math.round(state.plannedMs / 60000));
          if (settings.autoStartFocus) {
            set({
              ...setSnapshot(runningSnapshot('focus', settings, state.completedFocusSessions, Date.now()), 'running', Date.now() + durationMsFor('focus', settings)),
            });
          } else {
            set({
              ...setSnapshot(idleSnapshot('focus', settings, state.completedFocusSessions), 'idle', null),
            });
          }
        }
      },

      adjustMinutes: (deltaMinutes) => {
        const state = get();
        const delta = deltaMinutes * 60_000;
        if (state.status === 'running' && state.endsAt != null) {
          const now = Date.now();
          const endsAt = Math.max(now, state.endsAt + delta);
          const left = remainingMs(endsAt, now);
          set({ endsAt, remainingMs: left, plannedMs: Math.max(left, state.plannedMs + delta) });
        } else if (state.status === 'paused') {
          const left = remainingMs(state.remainingMs + delta, 0);
          set({ remainingMs: left, plannedMs: Math.max(left, state.plannedMs + delta) });
        }
      },

      setMode: (mode) => {
        const state = get();
        if (state.status === 'running' || state.mode === mode) return;
        logFocusTime(state, Date.now());
        set({ ...setSnapshot(idleSnapshot(mode, currentSettings(), state.completedFocusSessions), 'idle', null) });
      },

      syncIdle: () => {
        const state = get();
        if (state.status !== 'idle') return;
        const planned = durationMsFor(state.mode, currentSettings());
        if (planned !== state.plannedMs) {
          set({ plannedMs: planned, remainingMs: planned });
        }
      },

      recover: () => {
        const state = get();
        if (state.status !== 'running' || state.endsAt == null) return;
        if (Date.now() >= state.endsAt) {
          get().complete();
        }
      },

      discard: () => {
        const state = get();
        set({
          ...setSnapshot(idleSnapshot(state.mode, currentSettings(), 0), 'idle', null),
        });
      },
    }),
    {
      name: 'focusly:timer',
      storage: createJSONStorage(() => storage),
    },
  ),
);

export { MODE_LABELS };
