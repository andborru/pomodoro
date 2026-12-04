import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import { AppError, errorBody } from './lib/errors.js';
import { createDb, type Db } from './db/index.js';
import { loadConfig, type AppConfig } from './config.js';
import { createResendMailer, registerMailer, type Mailer } from './auth/mailer.js';
import { registerAuthRoutes } from './auth/routes.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerProtectedRoutes } from './routes/protected.js';

export interface BuildAppOptions {
  config?: AppConfig;
  mailer?: Mailer;
  /** Testene injiserer sin egen klient mot testdatabasen. */
  db?: Db;
  logger?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Db;
    appConfig: AppConfig;
  }
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();
  const database = options.db ?? createDb(config.databaseUrl);
  const mailer =
    options.mailer ?? createResendMailer(config.resendApiKey, config.emailFrom, config.isProduction);

  const app = Fastify({
    logger: options.logger ?? { level: config.isProduction ? 'info' : 'warn' },
    trustProxy: config.trustProxy,
    bodyLimit: 2 * 1024 * 1024, // 2 MB – rommer import av historikk
  });

  app.decorate('db', database);
  app.decorate('appConfig', config);
  registerMailer(app, mailer);

  // Produksjon (Docker/Render): server den bygde frontenden fra samme opphav.
  // Tom/undefined i utvikling – da kjører Vite dev-server på 5173.
  const staticDir = config.staticDistDir?.trim() ?? '';
  const staticRoot = staticDir !== '' ? resolve(staticDir) : null;

  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
  });
  await app.register(cors, {
    origin: (origin, callback) => {
      if (origin == null || config.frontendOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      // Ukjent origin: svarer uten CORS-headere (nettleseren blokkerer lesing).
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  });
  await app.register(rateLimit, {
    global: false,
    // NB: plugin-en *kaster* returverdien – den må være en Error med statusCode.
    errorResponseBuilder: () =>
      new AppError('RATE_LIMITED', 'For mange forespørsler. Vent litt og prøv igjen.'),
  });

  // CSRF-forsvar for mutasjoner: SameSite=Lax + Origin-sjekk.
  // Nettleseren sender alltid Origin på tverr-nettsted POST/PATCH/DELETE,
  // så forespørsler med fremmed Origin avvises her (uavhengig av CORS).
  app.addHook('onRequest', async (request) => {
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') {
      return;
    }
    const origin = request.headers.origin;
    if (origin != null && !config.frontendOrigins.includes(origin)) {
      throw new AppError('FORBIDDEN', 'Ikke tillatt opphav.');
    }
  });

  app.setNotFoundHandler(async (request, reply) => {
    // SPA-fallback (standard hosting-mønster): appen er én side, så alle
    // ukjente GET/HEAD-stier utenfor /api får index.html. API-stier beholder
    // JSON-feilen på alle metoder.
    if (
      staticRoot !== null &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !request.url.startsWith('/api')
    ) {
      // Må returneres, ikke bare kalles – ellers sender Fastify svaret på nytt
      // etter at strømmen er i gang ("Reply was already sent").
      return reply.sendFile('index.html');
    }
    reply.status(404).send(errorBody('NOT_FOUND', 'Ressursen finnes ikke.'));
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      reply.status(error.status).send(errorBody(error.code, error.message));
      return;
    }
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const field = issue?.path.join('.') ?? '';
      const message = issue != null ? `${field.length > 0 ? `${field}: ` : ''}${issue.message}` : 'Ugyldig input.';
      reply.status(400).send(errorBody('INVALID_INPUT', message));
      return;
    }
    if (error.statusCode === 400) {
      // F.eks. ugyldig JSON-body.
      reply.status(400).send(errorBody('INVALID_INPUT', 'Ugyldig forespørsel.'));
      return;
    }
    if (error.statusCode === 429) {
      reply.status(429).send(errorBody('RATE_LIMITED', 'For mange forespørsler. Vent litt og prøv igjen.'));
      return;
    }
    request.log.error({ err: error }, 'Uventet feil');
    reply
      .status(500)
      .send(errorBody('INTERNAL', 'Noe gikk galt på serveren. Prøv igjen senere.'));
  });

  await app.register(registerHealthRoutes);
  await app.register(registerAuthRoutes);
  await app.register(registerProtectedRoutes);

  // Registreres sist, så eksplisitte /api-ruter alltid vinner over fil-wildcardet.
  // Filer som ikke finnes faller videre til notFound-handleren (SPA-fallback over).
  if (staticRoot !== null) {
    await app.register(fastifyStatic, { root: staticRoot, prefix: '/' });
  }

  return app;
}


