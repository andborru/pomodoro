/** Ren pomodoro-logikk – holdes fri for UI og DOM, slik at den kan testes. */

import type { Settings, TimerMode } from '../types';

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;
export const MIN_SESSIONS_BEFORE_LONG = 1;
export const MAX_SESSIONS_BEFORE_LONG = 12;

export const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'Fokus',
  shortBreak: 'Kort pause',
  longBreak: 'Lang pause',
};

type DurationSettings = Pick<Settings, 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes'>;

export function clampMinutes(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(value)));
}

export function clampSessionsBeforeLong(value: number): number {
  if (!Number.isFinite(value)) return 4;
  return Math.min(MAX_SESSIONS_BEFORE_LONG, Math.max(MIN_SESSIONS_BEFORE_LONG, Math.round(value)));
}

export function durationMsFor(mode: TimerMode, settings: DurationSettings): number {
  const minutes =
    mode === 'focus'
      ? settings.focusMinutes
      : mode === 'shortBreak'
        ? settings.shortBreakMinutes
        : settings.longBreakMinutes;
  return clampMinutes(minutes) * 60_000;
}

/**
 * Hvilken pause følger en fullført fokusøkt?
 * Etter N fullførte fokusøkter ( tellingen starter på 1) får man lang pause.
 */
export function nextBreakMode(
  completedFocusSessions: number,
  settings: Pick<Settings, 'sessionsBeforeLongBreak'>,
): 'shortBreak' | 'longBreak' {
  const every = clampSessionsBeforeLong(settings.sessionsBeforeLongBreak);
  return completedFocusSessions > 0 && completedFocusSessions % every === 0 ? 'longBreak' : 'shortBreak';
}

/** Faktisk brukt fokustid i pågående økt: akkumulert + nåværende løp. */
export function actualFocusSeconds(focusMsAccum: number, segmentStart: number | null, now: number): number {
  const ms = focusMsAccum + (segmentStart != null ? Math.max(0, now - segmentStart) : 0);
  return Math.floor(ms / 1000);
}

/** Gjenstående tid i en pågående økt (aldri negativ). */
export function remainingMs(endsAt: number, now: number): number {
  return Math.max(0, endsAt - now);
}
