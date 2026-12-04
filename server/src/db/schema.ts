import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { SoundId } from '../../../shared/constants.js';

/**
 * Datamodell. Merk:
 * - `focus_sessions.local_date` er dagens dato i BRUKERENS tidssone, slik at
 *   «timer i dag» og streak blir riktig også rundt midnatt.
 * - `tasks.id` og `focus_sessions.id` er klient-genererte UUID-er – det gjør
 *   opplasting idempotent (samme id kan sendes flere ganger uten duplikater).
 */

export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  timezone: text('timezone').notNull().default('Europe/Oslo'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const loginCodes = pgTable(
  'login_codes',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    email: text('email').notNull(),
    /** Kun sha256-hash av koden lagres – aldri koden selv. */
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('login_codes_email_idx').on(table.email)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** Primærnøkkelen ER sha256-hashen av tokenet i cookien. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    userAgent: text('user_agent'),
  },
  (table) => [index('sessions_user_idx').on(table.userId)],
);

/** Klar for fremtidig Google-innlogging (OAuth 2.0 / OIDC). */
export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('oauth_provider_account_idx').on(table.provider, table.providerAccountId)],
);

export const settings = pgTable('settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  focusMinutes: integer('focus_minutes').notNull(),
  shortBreakMinutes: integer('short_break_minutes').notNull(),
  longBreakMinutes: integer('long_break_minutes').notNull(),
  sessionsBeforeLongBreak: integer('sessions_before_long_break').notNull(),
  autoStartBreaks: boolean('auto_start_breaks').notNull(),
  autoStartFocus: boolean('auto_start_focus').notNull(),
  dailyGoalHours: doublePrecision('daily_goal_hours').notNull(),
  theme: text('theme').notNull(),
  background: text('background').notNull(),
  masterVolume: doublePrecision('master_volume').notNull(),
  soundVolumes: jsonb('sound_volumes').$type<Record<SoundId, number>>().notNull(),
  notificationsEnabled: boolean('notifications_enabled').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    done: boolean('done').notNull().default(false),
    estimatedPomodoros: integer('estimated_pomodoros'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('tasks_user_order_idx').on(table.userId, table.sortOrder)],
);

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Slettes oppgaven, kobles økten løs i stedet for å slettes. */
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    /** yyyy-MM-dd i brukerens tidssone. */
    localDate: date('local_date', { mode: 'string' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('focus_sessions_user_date_idx').on(table.userId, table.localDate),
    index('focus_sessions_user_started_idx').on(table.userId, table.startedAt),
  ],
);
