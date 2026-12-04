import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { AppError } from '../lib/errors.js';
import { addDaysToDateString, localDateInTimezone, mondayOfDateString, todayInTimezone } from '../lib/local-date.js';
import { computeSummary } from '../lib/summary.js';
import type { Db } from '../db/index.js';
import { focusSessions, settings, tasks, users } from '../db/schema.js';
import { destroySession, readSession, toUserDto, type AuthUser } from '../auth/session.js';
import { DEFAULT_SETTINGS, SESSION_COOKIE_NAME } from '../../../shared/constants.js';
import {
  focusSessionPatchSchema,
  focusSessionSchema,
  importSchema,
  mePatchSchema,
  sessionRangeQuerySchema,
  settingsPatchSchema,
  taskPatchSchema,
  taskReorderSchema,
  taskSchema,
  uuidSchema,
  type FocusSessionDto,
  type SettingsDto,
  type TaskDto,
} from '../../../shared/schemas.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser;
  }
}

/* ---------- DTO-hjelpere ---------- */

type SettingsRow = typeof settings.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;
type SessionRow = typeof focusSessions.$inferSelect;

function toSettingsDto(row: SettingsRow): SettingsDto {
  return {
    focusMinutes: row.focusMinutes,
    shortBreakMinutes: row.shortBreakMinutes,
    longBreakMinutes: row.longBreakMinutes,
    sessionsBeforeLongBreak: row.sessionsBeforeLongBreak,
    autoStartBreaks: row.autoStartBreaks,
    autoStartFocus: row.autoStartFocus,
    dailyGoalHours: row.dailyGoalHours,
    theme: row.theme === 'light' ? 'light' : 'dark',
    background: row.background,
    masterVolume: row.masterVolume,
    soundVolumes: row.soundVolumes,
    notificationsEnabled: row.notificationsEnabled,
  };
}

function toTaskDto(row: TaskRow): TaskDto {
  return {
    id: row.id,
    title: row.title,
    done: row.done,
    estimatedPomodoros: row.estimatedPomodoros,
    order: row.sortOrder,
    createdAt: row.createdAt.getTime(),
  };
}

function toSessionDto(row: SessionRow): FocusSessionDto {
  return {
    id: row.id,
    startedAt: row.startedAt.getTime(),
    endedAt: row.endedAt.getTime(),
    durationSeconds: row.durationSeconds,
    taskId: row.taskId,
  };
}

function requireId(request: FastifyRequest): string {
  const params = request.params as Record<string, unknown>;
  const result = uuidSchema.safeParse(params['id']);
  if (!result.success) throw new AppError('INVALID_INPUT', 'Ugyldig id.');
  return result.data;
}

async function getOrCreateSettings(db: Db, userId: string): Promise<SettingsRow> {
  const [existing] = await db.select().from(settings).where(eq(settings.userId, userId)).limit(1);
  if (existing != null) return existing;
  await db
    .insert(settings)
    .values({ userId, ...DEFAULT_SETTINGS })
    .onConflictDoNothing();
  const [row] = await db.select().from(settings).where(eq(settings.userId, userId)).limit(1);
  if (row == null) throw new AppError('INTERNAL', 'Kunne ikke lese innstillinger.');
  return row;
}

/** from/to med fornuftsverdier og grense på periode-lengde. */
function resolveRange(
  query: { from?: string; to?: string },
  today: string,
  maxDays: number,
): { from: string; to: string } {
  const to = query.to ?? today;
  const from = query.from ?? addDaysToDateString(to, -(maxDays - 1));
  if (from > to) throw new AppError('INVALID_INPUT', 'from må være før eller lik to.');
  const spanDays = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  if (spanDays > maxDays) {
    throw new AppError('INVALID_INPUT', `Perioden kan være maks ${maxDays} dager.`);
  }
  return { from, to };
}

/**
 * Idempotent lagring av en oppgave med klient-generert id.
 * En id som tilhører en annen konto gir CONFLICT – aldri stille overskriving.
 */
async function upsertTask(db: Db, userId: string, input: TaskDto): Promise<'created' | 'updated'> {
  const [existing] = await db.select({ userId: tasks.userId }).from(tasks).where(eq(tasks.id, input.id)).limit(1);
  if (existing != null && existing.userId !== userId) {
    throw new AppError('CONFLICT', 'Ressursen tilhører en annen konto.');
  }
  const values = {
    title: input.title,
    done: input.done,
    estimatedPomodoros: input.estimatedPomodoros ?? null,
    sortOrder: input.order,
    updatedAt: new Date(),
  };
  if (existing != null) {
    await db
      .update(tasks)
      .set(values)
      .where(and(eq(tasks.id, input.id), eq(tasks.userId, userId)));
    return 'updated';
  }
  await db.insert(tasks).values({ id: input.id, userId, ...values, createdAt: new Date(input.createdAt) });
  return 'created';
}

/** Idempotent lagring av en fokusøkt; local_date beregnes i brukerens tidssone. */
async function upsertSession(db: Db, user: AuthUser, input: FocusSessionDto): Promise<'created' | 'updated'> {
  const endedAt = input.endedAt ?? input.startedAt + input.durationSeconds * 1000;
  if (endedAt <= input.startedAt) {
    throw new AppError('INVALID_INPUT', 'Sluttid må være etter starttid.');
  }
  // Oppgaven må tilhøre brukeren – ellers kobles økten løs (null).
  let taskId: string | null = input.taskId ?? null;
  if (taskId != null) {
    const [task] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
      .limit(1);
    if (task == null) taskId = null;
  }
  const [existing] = await db
    .select({ userId: focusSessions.userId })
    .from(focusSessions)
    .where(eq(focusSessions.id, input.id))
    .limit(1);
  if (existing != null && existing.userId !== user.id) {
    throw new AppError('CONFLICT', 'Ressursen tilhører en annen konto.');
  }
  const values = {
    startedAt: new Date(input.startedAt),
    endedAt: new Date(endedAt),
    durationSeconds: input.durationSeconds,
    taskId,
    localDate: localDateInTimezone(input.startedAt, user.timezone),
  };
  if (existing != null) {
    await db.update(focusSessions).set(values).where(eq(focusSessions.id, input.id));
    return 'updated';
  }
  await db.insert(focusSessions).values({ id: input.id, userId: user.id, ...values });
  return 'created';
}

async function fetchUser(db: Db, userId: string) {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (row == null) throw new AppError('NOT_FOUND', 'Brukeren finnes ikke.');
  return row;
}

/* ---------- Ruter ---------- */

export async function registerProtectedRoutes(app: FastifyInstance): Promise<void> {
  // Auth-guard: alle ruter i dette omfanget krever gyldig sesjons-cookie.
  app.addHook('preHandler', async (request) => {
    const user = await readSession(app.db, request.cookies[SESSION_COOKIE_NAME]);
    if (user == null) throw new AppError('UNAUTHENTICATED', 'Du må være logget inn.');
    request.user = user;
  });

  /* ----- /api/me ----- */

  app.get('/api/me', async (request) => {
    const userRow = await fetchUser(app.db, request.user.id);
    const settingsRow = await getOrCreateSettings(app.db, request.user.id);
    return { user: toUserDto(userRow), settings: toSettingsDto(settingsRow) };
  });

  app.patch('/api/me', async (request) => {
    const patch = mePatchSchema.parse(request.body);
    if (Object.keys(patch).length === 0) {
      return { user: toUserDto(await fetchUser(app.db, request.user.id)) };
    }
    const [updated] = await app.db
      .update(users)
      .set(patch)
      .where(eq(users.id, request.user.id))
      .returning();
    if (updated == null) throw new AppError('NOT_FOUND', 'Brukeren finnes ikke.');
    return { user: toUserDto(updated) };
  });

  app.delete('/api/me', async (request, reply) => {
    await app.db.delete(users).where(eq(users.id, request.user.id)); // alt kaskaderer
    await destroySession(app.db, request.cookies[SESSION_COOKIE_NAME]);
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    reply.status(204);
    return reply.send();
  });

  /* ----- /api/settings ----- */

  app.get('/api/settings', async (request) => {
    const row = await getOrCreateSettings(app.db, request.user.id);
    return { settings: toSettingsDto(row) };
  });

  app.put('/api/settings', async (request) => {
    const patch = settingsPatchSchema.parse(request.body);
    await getOrCreateSettings(app.db, request.user.id);
    if (Object.keys(patch).length > 0) {
      await app.db
        .update(settings)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(settings.userId, request.user.id));
    }
    const row = await getOrCreateSettings(app.db, request.user.id);
    return { settings: toSettingsDto(row) };
  });

  /* ----- /api/tasks ----- */

  app.get('/api/tasks', async (request) => {
    const rows = await app.db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, request.user.id))
      .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt));
    return { tasks: rows.map(toTaskDto) };
  });

  app.post('/api/tasks', async (request, reply) => {
    const input = taskSchema.parse(request.body);
    const outcome = await upsertTask(app.db, request.user.id, input);
    const [row] = await app.db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1);
    if (row == null) throw new AppError('INTERNAL', 'Kunne ikke lagre oppgaven.');
    reply.status(outcome === 'created' ? 201 : 200);
    return { task: toTaskDto(row) };
  });

  app.patch('/api/tasks/:id', async (request) => {
    const id = requireId(request);
    const patch = taskPatchSchema.parse(request.body);
    const [row] = await app.db
      .update(tasks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(tasks.id, id), eq(tasks.userId, request.user.id)))
      .returning();
    if (row == null) throw new AppError('NOT_FOUND', 'Oppgaven finnes ikke.');
    return { task: toTaskDto(row) };
  });

  app.delete('/api/tasks/:id', async (request, reply) => {
    const id = requireId(request);
    const rows = await app.db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, request.user.id)))
      .returning({ id: tasks.id });
    if (rows.length === 0) throw new AppError('NOT_FOUND', 'Oppgaven finnes ikke.');
    reply.status(204);
    return reply.send();
  });

  app.post('/api/tasks/reorder', async (request) => {
    const { ids } = taskReorderSchema.parse(request.body);
    let updated = 0;
    await app.db.transaction(async (tx) => {
      for (const [index, id] of ids.entries()) {
        const rows = await tx
          .update(tasks)
          .set({ sortOrder: index, updatedAt: new Date() })
          .where(and(eq(tasks.id, id), eq(tasks.userId, request.user.id)))
          .returning({ id: tasks.id });
        updated += rows.length;
      }
    });
    return { updated };
  });

  /* ----- /api/sessions ----- */

  app.get('/api/sessions', async (request) => {
    const query = sessionRangeQuerySchema.parse(request.query);
    const today = todayInTimezone(request.user.timezone);
    const { from, to } = resolveRange(query, today, 366);
    const rows = await app.db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, request.user.id),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
        ),
      )
      .orderBy(desc(focusSessions.startedAt))
      .limit(1000);
    return { sessions: rows.map(toSessionDto) };
  });

  app.post('/api/sessions', async (request, reply) => {
    const input = focusSessionSchema.parse(request.body);
    const outcome = await upsertSession(app.db, request.user, input);
    const [row] = await app.db
      .select()
      .from(focusSessions)
      .where(eq(focusSessions.id, input.id))
      .limit(1);
    if (row == null) throw new AppError('INTERNAL', 'Kunne ikke lagre økten.');
    reply.status(outcome === 'created' ? 201 : 200);
    return { session: toSessionDto(row) };
  });

  app.patch('/api/sessions/:id', async (request) => {
    const id = requireId(request);
    const patch = focusSessionPatchSchema.parse(request.body);
    const [existing] = await app.db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, request.user.id)))
      .limit(1);
    if (existing == null) throw new AppError('NOT_FOUND', 'Økten finnes ikke.');

    const startedAt = patch.startedAt ?? existing.startedAt.getTime();
    const endedAt = patch.endedAt ?? existing.endedAt.getTime();
    const durationSeconds = patch.durationSeconds ?? existing.durationSeconds;
    if (endedAt <= startedAt) {
      throw new AppError('INVALID_INPUT', 'Sluttid må være etter starttid.');
    }

    let taskId = existing.taskId;
    if (patch.taskId !== undefined) {
      taskId = patch.taskId;
      if (taskId != null) {
        const [task] = await app.db
          .select({ id: tasks.id })
          .from(tasks)
          .where(and(eq(tasks.id, taskId), eq(tasks.userId, request.user.id)))
          .limit(1);
        if (task == null) throw new AppError('INVALID_INPUT', 'Oppgaven finnes ikke.');
      }
    }

    const [updated] = await app.db
      .update(focusSessions)
      .set({
        startedAt: new Date(startedAt),
        endedAt: new Date(endedAt),
        durationSeconds,
        taskId,
        localDate: localDateInTimezone(startedAt, request.user.timezone),
      })
      .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, request.user.id)))
      .returning();
    if (updated == null) throw new AppError('INTERNAL', 'Kunne ikke lagre økten.');
    return { session: toSessionDto(updated) };
  });

  app.delete('/api/sessions/:id', async (request, reply) => {
    const id = requireId(request);
    const rows = await app.db
      .delete(focusSessions)
      .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, request.user.id)))
      .returning({ id: focusSessions.id });
    if (rows.length === 0) throw new AppError('NOT_FOUND', 'Økten finnes ikke.');
    reply.status(204);
    return reply.send();
  });

  /* ----- /api/stats ----- */

  app.get('/api/stats/daily', async (request) => {
    const query = sessionRangeQuerySchema.parse(request.query);
    const today = todayInTimezone(request.user.timezone);
    const { from, to } = resolveRange(query, today, 400);
    const rows = await app.db
      .select({
        date: focusSessions.localDate,
        totalSeconds: sql<number>`coalesce(sum(${focusSessions.durationSeconds}), 0)::int`,
        sessionCount: sql<number>`count(*)::int`,
      })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, request.user.id),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
        ),
      )
      .groupBy(focusSessions.localDate)
      .orderBy(asc(focusSessions.localDate));
    return { days: rows };
  });

  app.get('/api/stats/summary', async (request) => {
    const rows = await app.db
      .select({
        date: focusSessions.localDate,
        seconds: sql<number>`coalesce(sum(${focusSessions.durationSeconds}), 0)::int`,
      })
      .from(focusSessions)
      .where(eq(focusSessions.userId, request.user.id))
      .groupBy(focusSessions.localDate);
    return computeSummary({ days: rows, today: todayInTimezone(request.user.timezone) });
  });

  /**
   * Global topp-liste: mest fokustid i perioden på tvers av alle brukere.
   * Default periode er inneværende uke (mandag og frem til i dag).
   * Navnet er displayName hvis satt – ellers lokal-delen av e-posten.
   * Full e-post-adresse eksponeres aldri.
   */
  app.get('/api/stats/leaderboard', async (request) => {
    const query = sessionRangeQuerySchema.parse(request.query);
    const today = todayInTimezone(request.user.timezone);
    const to = query.to ?? today;
    const from = query.from ?? mondayOfDateString(to);
    if (from > to) throw new AppError('INVALID_INPUT', 'from må være før eller lik to.');
    const spanDays = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
    if (spanDays > 31) {
      throw new AppError('INVALID_INPUT', 'Perioden kan være maks 31 dager.');
    }

    // rank() over summen gir konkurranserangering (delt plass ved lik tid).
    const rows = await app.db
      .select({
        userId: focusSessions.userId,
        name: sql<string>`coalesce(nullif(${users.displayName}, ''), split_part(${users.email}, '@', 1))`,
        totalSeconds: sql<number>`coalesce(sum(${focusSessions.durationSeconds}), 0)::int`,
        sessionCount: sql<number>`count(*)::int`,
        rank: sql<number>`rank() over (order by sum(${focusSessions.durationSeconds}) desc)::int`,
      })
      .from(focusSessions)
      .innerJoin(users, eq(users.id, focusSessions.userId))
      .where(and(gte(focusSessions.localDate, from), lte(focusSessions.localDate, to)))
      .groupBy(focusSessions.userId, users.displayName, users.email);

    const active = rows
      .filter((row) => row.totalSeconds > 0)
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'nb'));
    const entries = active
      .filter((row) => row.rank <= 10)
      .map(({ rank, userId, name, totalSeconds, sessionCount }) => ({
        rank,
        userId,
        name,
        totalSeconds,
        sessionCount,
      }));
    const mine = active.find((row) => row.userId === request.user.id);
    return {
      from,
      to,
      entries,
      me:
        mine == null
          ? null
          : {
              rank: mine.rank,
              totalSeconds: mine.totalSeconds,
              sessionCount: mine.sessionCount,
            },
    };
  });

  /* ----- /api/export og /api/import ----- */

  app.get('/api/export', async (request) => {
    const userRow = await fetchUser(app.db, request.user.id);
    const settingsRow = await getOrCreateSettings(app.db, request.user.id);
    const taskRows = await app.db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, request.user.id))
      .orderBy(asc(tasks.sortOrder));
    const sessionRows = await app.db
      .select()
      .from(focusSessions)
      .where(eq(focusSessions.userId, request.user.id))
      .orderBy(asc(focusSessions.startedAt))
      .limit(100_000);
    return {
      app: 'focusly',
      version: 1,
      exportedAt: new Date().toISOString(),
      user: toUserDto(userRow),
      settings: toSettingsDto(settingsRow),
      tasks: taskRows.map(toTaskDto),
      sessions: sessionRows.map(toSessionDto),
    };
  });

  app.post('/api/import', async (request) => {
    const input = importSchema.parse(request.body);
    const counts = { tasks: 0, sessions: 0 };
    /** original id → ny id for oppgaver som ble kopiert med ny id. */
    const taskIdMap = new Map<string, string>();

    if (input.settings != null && Object.keys(input.settings).length > 0) {
      await getOrCreateSettings(app.db, request.user.id);
      await app.db
        .update(settings)
        .set({ ...input.settings, updatedAt: new Date() })
        .where(eq(settings.userId, request.user.id));
    }

    for (const task of input.tasks ?? []) {
      try {
        await upsertTask(app.db, request.user.id, task);
        counts.tasks++;
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'CONFLICT')) throw error;
        // Id-en tilhører en annen konto (typisk migrering fra en gammel konto):
        // kopier med ny id og husk koblingen, slik at økter følger oppgaven.
        const nyId = randomUUID();
        await upsertTask(app.db, request.user.id, { ...task, id: nyId });
        taskIdMap.set(task.id, nyId);
        counts.tasks++;
      }
    }

    for (const session of input.sessions ?? []) {
      const remappetTaskId =
        session.taskId != null ? (taskIdMap.get(session.taskId) ?? session.taskId) : undefined;
      const remappet =
        remappetTaskId !== undefined ? { ...session, taskId: remappetTaskId } : session;
      try {
        await upsertSession(app.db, request.user, remappet);
        counts.sessions++;
      } catch (error) {
        if (!(error instanceof AppError && error.code === 'CONFLICT')) throw error;
        await upsertSession(app.db, request.user, { ...remappet, id: randomUUID() });
        counts.sessions++;
      }
    }

    return { imported: counts };
  });
}
