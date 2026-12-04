import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { clamp, clampMinutes, clampSessionsBeforeLong } from '../lib/time';
import { storage } from '../lib/storage';
import { enqueue } from '../lib/outbox';
import type { Settings, SoundId, Theme } from '../types';

export const DEFAULT_SETTINGS: Settings = {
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
  soundVolumes: { rain: 0.6, cafe: 0.5, waves: 0.6, brown: 0.5 },
  notificationsEnabled: true,
};

function clampVolume(value: number | undefined, fallback: number): number {
  if (value == null || !Number.isFinite(value)) return fallback;
  return clamp(value, 0, 1);
}

/** Sikrer at lagrede verdier alltid er gyldige (også ved oppgradering fra eldre versjoner). */
export function sanitizeSettings(input: Partial<Settings>): Settings {
  const volumes = { ...DEFAULT_SETTINGS.soundVolumes } as Record<SoundId, number>;
  const storedVolumes = input.soundVolumes ?? DEFAULT_SETTINGS.soundVolumes;
  for (const id of ['rain', 'cafe', 'waves', 'brown'] as const) {
    volumes[id] = clampVolume(storedVolumes?.[id], DEFAULT_SETTINGS.soundVolumes[id]);
  }
  return {
    focusMinutes: clampMinutes(input.focusMinutes ?? DEFAULT_SETTINGS.focusMinutes),
    shortBreakMinutes: clampMinutes(input.shortBreakMinutes ?? DEFAULT_SETTINGS.shortBreakMinutes),
    longBreakMinutes: clampMinutes(input.longBreakMinutes ?? DEFAULT_SETTINGS.longBreakMinutes),
    sessionsBeforeLongBreak: clampSessionsBeforeLong(input.sessionsBeforeLongBreak ?? DEFAULT_SETTINGS.sessionsBeforeLongBreak),
    autoStartBreaks: Boolean(input.autoStartBreaks),
    autoStartFocus: Boolean(input.autoStartFocus),
    dailyGoalHours: clamp(Number(input.dailyGoalHours ?? DEFAULT_SETTINGS.dailyGoalHours) || 0, 0, 24),
    theme: input.theme === 'light' ? 'light' : 'dark',
    background:
      typeof input.background === 'string' && input.background.length > 0
        ? input.background
        : DEFAULT_SETTINGS.background,
    masterVolume: clampVolume(input.masterVolume, DEFAULT_SETTINGS.masterVolume),
    soundVolumes: volumes,
    notificationsEnabled: input.notificationsEnabled !== false,
  };
}

interface SettingsState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  setTheme: (theme: Theme) => void;
  reset: () => void;
}

/** Sender hele innstillingsobjektet til serveren via outboxen. */
function pushSettings(settings: Settings): void {
  enqueue({ key: 'settings-put', kind: 'settings-put', settings });
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      update: (patch) =>
        set((state) => {
          const settings = sanitizeSettings({ ...state.settings, ...patch });
          pushSettings(settings);
          return { settings };
        }),
      setTheme: (theme) =>
        set((state) => {
          const settings = { ...state.settings, theme };
          pushSettings(settings);
          return { settings };
        }),
      reset: () => {
        pushSettings(DEFAULT_SETTINGS);
        return { settings: DEFAULT_SETTINGS };
      },
    }),
    {
      name: 'focusly:settings',
      storage: createJSONStorage(() => storage),
      merge: (persisted, current) => {
        const persistedSettings = (persisted as { settings?: Partial<Settings> } | undefined)?.settings;
        return {
          ...current,
          settings: sanitizeSettings({ ...DEFAULT_SETTINGS, ...(persistedSettings ?? {}) }),
        };
      },
    },
  ),
);
