import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { createDb } from '../db/index.js';
import { loginCodes, users } from '../db/schema.js';
import type { AppConfig } from '../config.js';
import type { Mailer } from '../auth/mailer.js';
import { TEST_DATABASE_URL } from './constants.js';

const mailer: Mailer = {
  async sendLoginCode() {
    /* koden trengs ikke her */
  },
};

const config: AppConfig = {
  databaseUrl: TEST_DATABASE_URL,
  port: 0,
  host: '127.0.0.1',
  isProduction: false,
  frontendOrigins: ['http://localhost:5173'],
  cookieSecure: false,
  resendApiKey: '',
  emailFrom: 'Focusly <test@focusly.dev>',
  requestCodeMax: 10,
  requestCodeWindowMin: 15,
  verifyCodeMax: 100,
  verifyCodeWindowMin: 15,
  codesPerEmail: 2,
  trustProxy: false,
  runMigrations: false,
};

let app: FastifyInstance;
let server: Server;

beforeAll(async () => {
  const db = createDb(TEST_DATABASE_URL);
  await db.delete(loginCodes);
  await db.delete(users);
  app = await buildApp({ config, db, mailer, logger: false });
  await app.listen({ port: 0, host: '127.0.0.1' });
  server = app.server as unknown as Server;
});

afterAll(async () => {
  await app.close();
});

describe('rate limiting', () => {
  it('begrenser antall nye koder per e-post', async () => {
    const email = 'samme@eksempel.no';
    for (let i = 0; i < config.codesPerEmail; i++) {
      const res = await supertest(server).post('/api/auth/request-code').send({ email });
      expect(res.statusCode).toBe(202);
    }
    const blokkert = await supertest(server).post('/api/auth/request-code').send({ email });
    expect(blokkert.statusCode).toBe(429);
    expect(blokkert.body.error.code).toBe('RATE_LIMITED');
  });

  it('begrenser antall forespørsler per IP', async () => {
    // requestCodeMax = 10; de tre første ble brukt i testen over.
    for (let i = 0; i < 7; i++) {
      const res = await supertest(server)
        .post('/api/auth/request-code')
        .send({ email: `ip${i}@eksempel.no` });
      expect(res.statusCode).toBe(202);
    }
    const blokkert = await supertest(server)
      .post('/api/auth/request-code')
      .send({ email: 'ip-flere@eksempel.no' });
    expect(blokkert.statusCode).toBe(429);
  });
});
