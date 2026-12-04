/**
 * Konstanter som deles mellom frontend og backend – ingen tunge imports her.
 * Kun verdier og typer, slik at frontend kan hente dem uten å dra inn zod.
 */

export const SOUND_IDS = ['rain', 'cafe', 'waves', 'brown'] as const;
export type SoundId = (typeof SOUND_IDS)[number];

export const SESSION_COOKIE_NAME = 'focusly_session';

/** Engangskode for innlogging: 6 siffer, gyldig i 10 minutter. */
export const LOGIN_CODE_TTL_MINUTES = 10;
export const LOGIN_CODE_MAX_ATTEMPTS = 5;

/** Inloggingssesjon: utløper etter 30 dager, forlenges ved bruk. */
export const SESSION_TTL_DAYS = 30;

/** Standardinnstillinger – én kilde for både server (nye kontoer) og frontend. */
export const DEFAULT_SETTINGS = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  dailyGoalHours: 4,
  theme: 'dark',
  background: 'forest',
  masterVolume: 0.7,
  soundVolumes: { rain: 0.6, cafe: 0.5, waves: 0.6, brown: 0.5 } as Record<SoundId, number>,
  notificationsEnabled: true,
} as const;
