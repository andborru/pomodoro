import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors.js';
import type { Db } from '../db/index.js';
import { settings, users } from '../db/schema.js';
import { DEFAULT_SETTINGS, SESSION_COOKIE_NAME } from '../../../shared/constants.js';
import { requestCodeSchema, verifyCodeSchema } from '../../../shared/schemas.js';
import { createLoginCode, verifyLoginCode } from './codes.js';
import { createSession, destroySession, toUserDto } from './session.js';

/** Finner eller oppretter brukeren – kontoen lages automatisk ved første innlogging. */
async function getOrCreateUser(db: Db, email: string) {
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing != null) return existing;

  try {
    const [created] = await db.insert(users).values({ email }).returning();
    if (created == null) throw new Error('Kunne ikke opprette bruker.');
    await db
      .insert(settings)
      .values({ userId: created.id, ...DEFAULT_SETTINGS })
      .onConflictDoNothing();
    return created;
  } catch (error) {
    // Kappløp ved samtidig innlogging med samme e-post: raden ble nettopp opprettet.
    if (error instanceof Error && error.message.includes('duplicate key')) {
      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (row != null) return row;
    }
    throw error;
  }
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/api/auth/request-code',
    {
      config: {
        rateLimit: {
          max: app.appConfig.requestCodeMax,
          timeWindow: app.appConfig.requestCodeWindowMin * 60_000,
        },
      },
    },
    async (request, reply) => {
      const { email } = requestCodeSchema.parse(request.body);
      const { code } = await createLoginCode(app.db, email, app.appConfig.codesPerEmail);
      try {
        await app.mailer.sendLoginCode(email, code);
      } catch {
        // Logg aldri koden eller e-posten her.
        app.log.warn('Kunne ikke sende innloggingskode.');
        throw new AppError('INTERNAL', 'Kunne ikke sende koden. Prøv igjen om litt.');
      }
      // Generisk 202 – avslører ikke om e-posten er registrert fra før.
      reply.status(202);
      return { sent: true };
    },
  );

  app.post(
    '/api/auth/verify-code',
    {
      config: {
        rateLimit: {
          max: app.appConfig.verifyCodeMax,
          timeWindow: app.appConfig.verifyCodeWindowMin * 60_000,
        },
      },
    },
    async (request, reply) => {
      const { email, code } = verifyCodeSchema.parse(request.body);
      const outcome = await verifyLoginCode(app.db, email, code);
      if (!outcome.ok) {
        throw new AppError('UNAUTHENTICATED', 'Ugyldig eller utløpt kode.');
      }
      const user = await getOrCreateUser(app.db, email);
      await createSession(app.db, reply, app.appConfig, user.id, request.headers['user-agent']);
      reply.status(200);
      return { user: toUserDto(user) };
    },
  );

  app.post('/api/auth/logout', async (request, reply) => {
    await destroySession(app.db, request.cookies[SESSION_COOKIE_NAME]);
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    reply.status(204);
    return reply.send();
  });
}
