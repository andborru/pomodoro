import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply } from 'fastify';
import { generateSessionToken, sha256Hex } from '../lib/crypto.js';
import type { Db } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import { SESSION_COOKIE_NAME, SESSION_TTL_DAYS } from '../../../shared/constants.js';
import type { UserDto } from '../../../shared/schemas.js';
import type { AppConfig } from '../config.js';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  timezone: string;
}

const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
/** Ved mindre enn 15 dager igjen, forlenges sesjonen ved bruk. */
const SESSION_EXTEND_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;
/** DB-skriv av `last_used_at` og `expires_at` maks én gang i minuttet. */
const SESSION_TOUCH_INTERVAL_MS = 60_000;

/** Oppretter en sesjon i DB-en og setter httpOnly-cookie på svaret. */
export async function createSession(
  database: Db,
  reply: FastifyReply,
  config: AppConfig,
  userId: string,
  userAgent: string | undefined,
): Promise<void> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await database.insert(sessions).values({
    id: sha256Hex(token),
    userId,
    expiresAt,
    userAgent: userAgent?.slice(0, 200) ?? null,
  });
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    expires: expiresAt,
  });
}

/**
 * Slår opp sesjonen fra cookien, forlenger den ved behov og returnerer brukeren.
 * Returnerer null uten sesjon/ved utløpt sesjon – 401 håndteres av guard-en.
 */
export async function readSession(database: Db, token: string | undefined): Promise<AuthUser | null> {
  if (token == null || token.length === 0) return null;
  const id = sha256Hex(token);
  const rows = await database
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastUsedAt: sessions.lastUsedAt,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      timezone: users.timezone,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);

  const row = rows[0];
  if (row == null) return null;

  const now = Date.now();
  const shouldTouch = now - row.lastUsedAt.getTime() > SESSION_TOUCH_INTERVAL_MS;
  const shouldExtend = row.expiresAt.getTime() - now < SESSION_EXTEND_THRESHOLD_MS;
  if (shouldTouch || shouldExtend) {
    await database
      .update(sessions)
      .set({
        lastUsedAt: new Date(now),
        ...(shouldExtend ? { expiresAt: new Date(now + SESSION_TTL_MS) } : {}),
      })
      .where(eq(sessions.id, row.sessionId));
  }

  return {
    id: row.userId,
    email: row.email,
    displayName: row.displayName,
    timezone: row.timezone,
  };
}

/** Sletter sesjonen (hashen) og tømmer cookien. */
export async function destroySession(database: Db, token: string | undefined): Promise<void> {
  if (token == null || token.length === 0) return;
  await database.delete(sessions).where(eq(sessions.id, sha256Hex(token)));
}

export function toUserDto(user: {
  id: string;
  email: string;
  displayName: string | null;
  timezone: string;
  createdAt: Date;
}): UserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    timezone: user.timezone,
    createdAt: user.createdAt.getTime(),
  };
}
