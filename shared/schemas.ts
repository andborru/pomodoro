/**
 * Delte Zod-skjemaer – énkilde for API-validering (server) og typer
 * (frontend importerer typene med `import type`, så zod følger ikke med i
 * klient-bunten).
 */

import { z } from 'zod';
import { DEFAULT_SETTINGS, SOUND_IDS } from './constants.js';

/* ---------- Primitiver ---------- */

export const emailSchema = z.string().trim().toLowerCase().email().max(200);

export const loginCodeSchema = z.string().trim().regex(/^\d{6}$/, 'Koden må bestå av 6 siffer');

/** yyyy-MM-dd */
export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Må være yyyy-MM-dd');

export const uuidSchema = z.string().uuid();

export const epochMsSchema = z.number().int().positive();

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Ugyldig tidssone (må være en IANA-sone, f.eks. Europe/Oslo)');

/* ---------- Innstillinger ---------- */

const volumeSchema = z.number().min(0).max(1);

export const soundVolumesSchema = z.object(
  Object.fromEntries(SOUND_IDS.map((id) => [id, volumeSchema])) as Record<
    (typeof SOUND_IDS)[number],
    typeof volumeSchema
  >,
);

export const settingsSchema = z.object({
  focusMinutes: z.number().int().min(1).max(180),
  shortBreakMinutes: z.number().int().min(1).max(180),
  longBreakMinutes: z.number().int().min(1).max(180),
  sessionsBeforeLongBreak: z.number().int().min(1).max(12),
  autoStartBreaks: z.boolean(),
  autoStartFocus: z.boolean(),
  dailyGoalHours: z.number().min(0).max(24),
  theme: z.enum(['light', 'dark']),
  background: z.string().trim().min(1).max(100),
  masterVolume: volumeSchema,
  soundVolumes: soundVolumesSchema,
  notificationsEnabled: z.boolean(),
});
export type SettingsDto = z.infer<typeof settingsSchema>;

export const settingsPatchSchema = settingsSchema.partial();
export type SettingsPatchDto = z.infer<typeof settingsPatchSchema>;

/* ---------- Oppgaver ---------- */

export const taskSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
  estimatedPomodoros: z.number().int().min(1).max(50).nullable().optional(),
  /** Sorteringsindeks – DTO-navnet følger frontendens `order`. */
  order: z.number().int().min(0).max(9999),
  createdAt: epochMsSchema,
});
export type TaskDto = z.infer<typeof taskSchema>;

export const taskPatchSchema = taskSchema.partial().omit({ id: true, createdAt: true });
export type TaskPatchDto = z.infer<typeof taskPatchSchema>;

export const taskReorderSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(500),
});

/* ---------- Fokusøkter ---------- */

export const focusSessionSchema = z.object({
  id: uuidSchema,
  /** Hint fra klienten; serveren beregner alltid local_date selv. */
  date: dateStringSchema.optional(),
  startedAt: epochMsSchema,
  /** Kan utelates – serveren setter endedAt = startedAt + durationSeconds. */
  endedAt: epochMsSchema.optional(),
  durationSeconds: z.number().int().min(1).max(24 * 60 * 60),
  taskId: uuidSchema.nullable().optional(),
  type: z.literal('focus').optional(),
});
export type FocusSessionDto = z.infer<typeof focusSessionSchema>;

export const focusSessionPatchSchema = z.object({
  startedAt: epochMsSchema.optional(),
  endedAt: epochMsSchema.optional(),
  durationSeconds: z.number().int().min(1).max(24 * 60 * 60).optional(),
  taskId: uuidSchema.nullable().optional(),
});
export type FocusSessionPatchDto = z.infer<typeof focusSessionPatchSchema>;

export const sessionRangeQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
});

/* ---------- Statistikk ---------- */

export const statsDailyRowSchema = z.object({
  date: dateStringSchema,
  totalSeconds: z.number().int().min(0),
  sessionCount: z.number().int().min(0),
});
export type StatsDailyRowDto = z.infer<typeof statsDailyRowSchema>;

export const statsSummarySchema = z.object({
  todaySeconds: z.number().int().min(0),
  weekSeconds: z.number().int().min(0),
  monthSeconds: z.number().int().min(0),
  streakDays: z.number().int().min(0),
  averageActiveDaySeconds: z.number().int().min(0),
  bestDay: z
    .object({
      date: dateStringSchema,
      seconds: z.number().int().min(0),
    })
    .nullable(),
});
export type StatsSummaryDto = z.infer<typeof statsSummarySchema>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  userId: uuidSchema,
  /** displayName hvis satt, ellers lokal-delen av e-posten. Aldri full e-post. */
  name: z.string().min(1).max(60),
  totalSeconds: z.number().int().min(0),
  sessionCount: z.number().int().min(0),
});
export type LeaderboardEntryDto = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardResponseSchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  /** Topp 10 i perioden, sortert etter fokustid. */
  entries: z.array(leaderboardEntrySchema),
  /** Egen plassering – også utenfor topp 10. Null uten økter i perioden. */
  me: z
    .object({
      rank: z.number().int().min(1),
      totalSeconds: z.number().int().min(0),
      sessionCount: z.number().int().min(0),
    })
    .nullable(),
});
export type LeaderboardResponseDto = z.infer<typeof leaderboardResponseSchema>;

/* ---------- Bruker og autentisering ---------- */

export const userSchema = z.object({
  id: uuidSchema,
  email: emailSchema,
  displayName: z.string().trim().min(1).max(60).nullable(),
  timezone: timezoneSchema,
  createdAt: z.number().int().positive(),
});
export type UserDto = z.infer<typeof userSchema>;

export const meResponseSchema = z.object({
  user: userSchema,
  settings: settingsSchema,
});
export type MeResponseDto = z.infer<typeof meResponseSchema>;

export const mePatchSchema = z.object({
  displayName: z.string().trim().min(1).max(60).nullable().optional(),
  timezone: timezoneSchema.optional(),
});
export type MePatchDto = z.infer<typeof mePatchSchema>;

export const requestCodeSchema = z.object({ email: emailSchema });
export const verifyCodeSchema = z.object({
  email: emailSchema,
  code: loginCodeSchema,
});

/* ---------- Eksport/import ---------- */

export const importSchema = z.object({
  sessions: z.array(focusSessionSchema).max(5000).optional(),
  tasks: z.array(taskSchema).max(2000).optional(),
  settings: settingsPatchSchema.optional(),
});
export type ImportDto = z.infer<typeof importSchema>;

export const exportResponseSchema = z.object({
  app: z.literal('focusly'),
  version: z.literal(1),
  exportedAt: z.string(),
  user: userSchema,
  settings: settingsSchema,
  tasks: z.array(taskSchema),
  sessions: z.array(focusSessionSchema),
});
export type ExportResponseDto = z.infer<typeof exportResponseSchema>;

/* ---------- Feil ---------- */

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiErrorDto = z.infer<typeof apiErrorSchema>;

export { DEFAULT_SETTINGS };
