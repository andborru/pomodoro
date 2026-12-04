import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { AppError } from '../lib/errors.js';
import { generateLoginCode, safeEqualHex, sha256Hex } from '../lib/crypto.js';
import type { Db } from '../db/index.js';
import { loginCodes } from '../db/schema.js';
import { LOGIN_CODE_MAX_ATTEMPTS, LOGIN_CODE_TTL_MINUTES } from '../../../shared/constants.js';

export interface LoginCodeResult {
  /** Sendes aldri til klienten – kun videre til maileren. */
  code: string;
}

/**
 * Oppretter en ny engangskode for en e-post. Kun sha256-hashen lagres.
 * Per-e-post-grense: maks `codesPerEmail` nye koder innenfor TTL-vinduet.
 */
export async function createLoginCode(
  database: Db,
  email: string,
  codesPerEmail: number,
): Promise<LoginCodeResult> {
  const [{ count } = { count: 0 }] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(loginCodes)
    .where(
      and(
        eq(loginCodes.email, email),
        gt(loginCodes.createdAt, sql`now() - interval '${sql.raw(String(LOGIN_CODE_TTL_MINUTES))} minutes'`),
      ),
    );
  if (count >= codesPerEmail) {
    throw new AppError('RATE_LIMITED', 'For mange forespørsler. Prøv igjen om litt.');
  }

  // Kun siste kode skal være gyldig: marker tidligere ubrukte som brukt.
  await database
    .update(loginCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(loginCodes.email, email), isNull(loginCodes.usedAt)));

  const code = generateLoginCode();
  await database.insert(loginCodes).values({
    email,
    codeHash: sha256Hex(code),
    expiresAt: new Date(Date.now() + LOGIN_CODE_TTL_MINUTES * 60_000),
  });
  return { code };
}

export type VerifyOutcome =
  | { ok: true }
  | { ok: false; reason: 'invalid' | 'locked' | 'expired' };

/**
 * Verifiserer en engangskode. Maks LOGIN_CODE_MAX_ATTEMPTS feilforsøk på den
 * nyeste koden – deretter er den låst. Utfallet holdes bevisst generisk.
 */
export async function verifyLoginCode(
  database: Db,
  email: string,
  code: string,
): Promise<VerifyOutcome> {
  const [candidate] = await database
    .select()
    .from(loginCodes)
    .where(and(eq(loginCodes.email, email), isNull(loginCodes.usedAt)))
    .orderBy(desc(loginCodes.createdAt))
    .limit(1);

  const now = Date.now();

  if (candidate == null) return { ok: false, reason: 'invalid' };
  if (candidate.expiresAt.getTime() <= now) return { ok: false, reason: 'expired' };
  if (candidate.attempts >= LOGIN_CODE_MAX_ATTEMPTS) return { ok: false, reason: 'locked' };

  if (!safeEqualHex(candidate.codeHash, sha256Hex(code))) {
    // Atomisk inkrement – tåler samtidige forsøk.
    await database
      .update(loginCodes)
      .set({ attempts: sql`${loginCodes.attempts} + 1` })
      .where(eq(loginCodes.id, candidate.id));
    return { ok: false, reason: 'invalid' };
  }

  await database.update(loginCodes).set({ usedAt: new Date() }).where(eq(loginCodes.id, candidate.id));
  return { ok: true };
}

/** Rydder utløpte/brukte koder – kalles sjelden, gjerne i bakgrunnen. */
export async function pruneLoginCodes(database: Db): Promise<void> {
  await database.delete(loginCodes).where(sql`${loginCodes.expiresAt} < now() - interval '1 day'`);
}
