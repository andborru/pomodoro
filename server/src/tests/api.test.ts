import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.js';
import { createDb } from '../db/index.js';
import { loginCodes, users } from '../db/schema.js';
import type { AppConfig } from '../config.js';
import type { Mailer } from '../auth/mailer.js';
import { addDaysToDateString, mondayOfDateString, todayInTimezone } from '../lib/local-date.js';
import { TEST_DATABASE_URL } from './constants.js';

const captured: { to: string; code: string }[] = [];
const mailer: Mailer = {
  async sendLoginCode(to, code) {
    captured.push({ to, code });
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
  requestCodeMax: 100,
  requestCodeWindowMin: 10,
  verifyCodeMax: 100,
  verifyCodeWindowMin: 15,
  codesPerEmail: 100,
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

/** Logger inn med engangskode og returnerer cookie-strengen. */
async function login(email: string): Promise<string> {
  const before = captured.length;
  await supertest(server).post('/api/auth/request-code').send({ email });
  const entry = captured[before];
  if (entry == null) throw new Error('Ingen engangskode ble fanget opp.');
  const res = await supertest(server)
    .post('/api/auth/verify-code')
    .send({ email, code: entry.code });
  expect(res.statusCode).toBe(200);
  const setCookie = res.headers['set-cookie'];
  const first = Array.isArray(setCookie) ? setCookie[0] : String(setCookie);
  if (first == null || first === 'undefined') throw new Error('Ingen sesjonscookie ble satt.');
  return first.split(';')[0];
}

function lagØktInput(startedAt: number, durationSeconds: number, taskId?: string) {
  return {
    id: randomUUID(),
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    ...(taskId != null ? { taskId } : {}),
  };
}

describe('health', () => {
  it('svarer ok når databasen er oppe', async () => {
    const res = await supertest(server).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });
});

describe('innlogging med engangskode', () => {
  it('avviser ugyldig e-post med INVALID_INPUT', async () => {
    const res = await supertest(server).post('/api/auth/request-code').send({ email: 'ikke-en-epost' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  });

  it('fullfører flyten: kode → cookie → /me med standardinnstillinger', async () => {
    const cookie = await login('ola@eksempel.no');
    const res = await supertest(server).get('/api/me').set('Cookie', cookie);
    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe('ola@eksempel.no');
    expect(res.body.user.timezone).toBe('Europe/Oslo');
    expect(res.body.settings.focusMinutes).toBe(25);
  });

  it('setter HttpOnly- og SameSite=Lax-cookie', async () => {
    const email = 'kari@eksempel.no';
    const before = captured.length;
    await supertest(server).post('/api/auth/request-code').send({ email });
    const code = captured[before]?.code;
    const res = await supertest(server).post('/api/auth/verify-code').send({ email, code });
    const setCookie = res.headers['set-cookie'];
    const header = Array.isArray(setCookie) ? setCookie[0] : String(setCookie);
    expect(header).toContain('focusly_session=');
    expect(header).toContain('HttpOnly');
    expect(header).toContain('SameSite=Lax');
  });

  it('gir generisk 401 for feil kode', async () => {
    const email = 'feil@eksempel.no';
    await supertest(server).post('/api/auth/request-code').send({ email });
    const res = await supertest(server)
      .post('/api/auth/verify-code')
      .send({ email, code: '000001' });
    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('låser koden etter 5 feilforsøk', async () => {
    const email = 'laset@eksempel.no';
    const before = captured.length;
    await supertest(server).post('/api/auth/request-code').send({ email });
    const code = captured[before]?.code;
    for (let i = 0; i < 5; i++) {
      await supertest(server).post('/api/auth/verify-code').send({ email, code: '999999' });
    }
    const res = await supertest(server).post('/api/auth/verify-code').send({ email, code });
    expect(res.statusCode).toBe(401);
  });

  it('koden kan kun brukes én gang', async () => {
    const email = 'enkel@eksempel.no';
    const before = captured.length;
    await supertest(server).post('/api/auth/request-code').send({ email });
    const code = captured[before]?.code;
    const første = await supertest(server).post('/api/auth/verify-code').send({ email, code });
    expect(første.statusCode).toBe(200);
    const andre = await supertest(server).post('/api/auth/verify-code').send({ email, code });
    expect(andre.statusCode).toBe(401);
  });

  it('krever innlogging på beskyttede ruter', async () => {
    for (const path of ['/api/me', '/api/tasks', '/api/sessions', '/api/stats/summary']) {
      const res = await supertest(server).get(path);
      expect(res.statusCode).toBe(401);
    }
  });

  it('logger ut og trekker tilbake sesjonen', async () => {
    const cookie = await login('utlogg@eksempel.no');
    const res = await supertest(server).post('/api/auth/logout').set('Cookie', cookie);
    expect(res.statusCode).toBe(204);
    const etter = await supertest(server).get('/api/me').set('Cookie', cookie);
    expect(etter.statusCode).toBe(401);
  });
});

describe('sikkerhet', () => {
  it('avviser mutasjoner med fremmed Origin-header (CSRF-forsvar)', async () => {
    const res = await supertest(server)
      .post('/api/auth/request-code')
      .set('Origin', 'https://ondt-eksempel.no')
      .send({ email: 'csrf@eksempel.no' });
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('lar GET være unntatt Origin-sjekken', async () => {
    const res = await supertest(server)
      .get('/api/health')
      .set('Origin', 'https://ondt-eksempel.no');
    expect(res.statusCode).toBe(200);
  });

  it('svarer med riktige CORS-headere for frontendens origin', async () => {
    const res = await supertest(server)
      .options('/api/tasks')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.statusCode).toBeLessThan(400);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('ukjent rute gir konsistent feilkropp', async () => {
    const res = await supertest(server).get('/api/finnes-ikke');
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: expect.any(String) });
  });
});

describe('bruker og innstillinger', () => {
  it('oppdaterer visningsnavn og tidssone, og avviser ugyldig sone', async () => {
    const cookie = await login('profil@eksempel.no');
    const res = await supertest(server)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ displayName: 'Andrea', timezone: 'Europe/Oslo' });
    expect(res.statusCode).toBe(200);
    expect(res.body.user.displayName).toBe('Andrea');
    const ugyldig = await supertest(server)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ timezone: 'Mars/Olympus' });
    expect(ugyldig.statusCode).toBe(400);
  });

  it('lagrer innstillinger og beholder uendrede felt', async () => {
    const cookie = await login('innstillinger@eksempel.no');
    const res = await supertest(server)
      .put('/api/settings')
      .set('Cookie', cookie)
      .send({ focusMinutes: 50, theme: 'light' });
    expect(res.statusCode).toBe(200);
    expect(res.body.settings.focusMinutes).toBe(50);
    expect(res.body.settings.theme).toBe('light');
    expect(res.body.settings.shortBreakMinutes).toBe(5);
    const hentet = await supertest(server).get('/api/settings').set('Cookie', cookie);
    expect(hentet.body.settings.focusMinutes).toBe(50);
  });
});

describe('oppgaver', () => {
  it('støtter hele livssyklusen med klient-generert id', async () => {
    const cookie = await login('oppgaver@eksempel.no');
    const id = randomUUID();
    const opprettet = await supertest(server)
      .post('/api/tasks')
      .set('Cookie', cookie)
      .send({ id, title: 'Les bok', done: false, estimatedPomodoros: 3, order: 0, createdAt: Date.now() });
    expect(opprettet.statusCode).toBe(201);
    expect(opprettet.body.task.title).toBe('Les bok');

    const endret = await supertest(server)
      .patch(`/api/tasks/${id}`)
      .set('Cookie', cookie)
      .send({ done: true, title: 'Les ferdig boka' });
    expect(endret.statusCode).toBe(200);
    expect(endret.body.task.done).toBe(true);

    const slettet = await supertest(server).delete(`/api/tasks/${id}`).set('Cookie', cookie);
    expect(slettet.statusCode).toBe(204);
    const liste = await supertest(server).get('/api/tasks').set('Cookie', cookie);
    expect(liste.body.tasks).toHaveLength(0);
  });

  it('er idempotent: samme id oppdaterer i stedet for å duplisere', async () => {
    const cookie = await login('idempotent@eksempel.no');
    const input = { id: randomUUID(), title: 'Samme', done: false, order: 0, createdAt: Date.now() };
    const første = await supertest(server).post('/api/tasks').set('Cookie', cookie).send(input);
    expect(første.statusCode).toBe(201);
    const andre = await supertest(server)
      .post('/api/tasks')
      .set('Cookie', cookie)
      .send({ ...input, title: 'Oppdatert' });
    expect(andre.statusCode).toBe(200);
    const liste = await supertest(server).get('/api/tasks').set('Cookie', cookie);
    expect(liste.body.tasks).toHaveLength(1);
    expect(liste.body.tasks[0].title).toBe('Oppdatert');
  });

  it('er isolert mellom brukere', async () => {
    const cookieA = await login('isola@eksempel.no');
    const cookieB = await login('isolb@eksempel.no');
    const input = { id: randomUUID(), title: 'Hemmelig', done: false, order: 0, createdAt: Date.now() };
    await supertest(server).post('/api/tasks').set('Cookie', cookieA).send(input);

    const listeB = await supertest(server).get('/api/tasks').set('Cookie', cookieB);
    expect(listeB.body.tasks).toHaveLength(0);

    const patchB = await supertest(server)
      .patch(`/api/tasks/${input.id}`)
      .set('Cookie', cookieB)
      .send({ done: true });
    expect(patchB.statusCode).toBe(404);

    const deleteB = await supertest(server).delete(`/api/tasks/${input.id}`).set('Cookie', cookieB);
    expect(deleteB.statusCode).toBe(404);
  });

  it('reorder setter sorteringsrekkefølgen', async () => {
    const cookie = await login('rekke@eksempel.no');
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await supertest(server)
        .post('/api/tasks')
        .set('Cookie', cookie)
        .send({ id: randomUUID(), title: `Oppgave ${i}`, done: false, order: i, createdAt: Date.now() });
      ids.push(res.body.task.id);
    }
    const omordnet = [...ids].reverse();
    const res = await supertest(server)
      .post('/api/tasks/reorder')
      .set('Cookie', cookie)
      .send({ ids: omordnet });
    expect(res.statusCode).toBe(200);
    expect(res.body.updated).toBe(3);
    const liste = await supertest(server).get('/api/tasks').set('Cookie', cookie);
    expect(liste.body.tasks.map((t: { id: string }) => t.id)).toEqual(omordnet);
  });

  it('avviser ugyldig id-format', async () => {
    const cookie = await login('ugyldigid@eksempel.no');
    const res = await supertest(server)
      .patch('/api/tasks/ikke-en-uuid')
      .set('Cookie', cookie)
      .send({ done: true });
    expect(res.statusCode).toBe(400);
  });
});

describe('fokusøkter', () => {
  it('beregner local_date i brukerens tidssone (Europe/Oslo, vintertid)', async () => {
    const cookie = await login('tidssone@eksempel.no');
    const startedAt = Date.UTC(2026, 11, 3, 23, 30); // 23:30 UTC → 00:30 neste dag i Oslo
    const input = lagØktInput(startedAt, 600);
    const res = await supertest(server).post('/api/sessions').set('Cookie', cookie).send(input);
    expect(res.statusCode).toBe(201);
    const daily = await supertest(server)
      .get('/api/stats/daily?from=2026-12-04&to=2026-12-04')
      .set('Cookie', cookie);
    expect(daily.body.days).toEqual([{ date: '2026-12-04', totalSeconds: 600, sessionCount: 1 }]);
  });

  it('er idempotent på id – trygg å sende flere ganger (offline-kø)', async () => {
    const cookie = await login('koe@eksempel.no');
    const input = lagØktInput(Date.now() - 26 * 60_000, 1500);
    const første = await supertest(server).post('/api/sessions').set('Cookie', cookie).send(input);
    expect(første.statusCode).toBe(201);
    const andre = await supertest(server).post('/api/sessions').set('Cookie', cookie).send(input);
    expect(andre.statusCode).toBe(200);
    const liste = await supertest(server).get('/api/sessions').set('Cookie', cookie);
    expect(liste.body.sessions).toHaveLength(1);
  });

  it('patch og delete, med ownership-sjekk', async () => {
    const cookieA = await login('oekt-a@eksempel.no');
    const cookieB = await login('oekt-b@eksempel.no');
    const input = lagØktInput(Date.now() - 40 * 60_000, 1500);
    await supertest(server).post('/api/sessions').set('Cookie', cookieA).send(input);

    const patchA = await supertest(server)
      .patch(`/api/sessions/${input.id}`)
      .set('Cookie', cookieA)
      .send({ durationSeconds: 1200 });
    expect(patchA.statusCode).toBe(200);
    expect(patchA.body.session.durationSeconds).toBe(1200);

    const patchB = await supertest(server)
      .patch(`/api/sessions/${input.id}`)
      .set('Cookie', cookieB)
      .send({ durationSeconds: 1 });
    expect(patchB.statusCode).toBe(404);

    const deleteB = await supertest(server)
      .delete(`/api/sessions/${input.id}`)
      .set('Cookie', cookieB);
    expect(deleteB.statusCode).toBe(404);

    const deleteA = await supertest(server)
      .delete(`/api/sessions/${input.id}`)
      .set('Cookie', cookieA);
    expect(deleteA.statusCode).toBe(204);
  });

  it('kobler økten løs når oppgaven slettes', async () => {
    const cookie = await login('kobling@eksempel.no');
    const task = await supertest(server)
      .post('/api/tasks')
      .set('Cookie', cookie)
      .send({ id: randomUUID(), title: 'Midlertidig', done: false, order: 0, createdAt: Date.now() });
    const økt = await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookie)
      .send(lagØktInput(Date.now() - 20 * 60_000, 900, task.body.task.id));
    expect(økt.body.session.taskId).toBe(task.body.task.id);

    await supertest(server).delete(`/api/tasks/${task.body.task.id}`).set('Cookie', cookie);
    const liste = await supertest(server).get('/api/sessions').set('Cookie', cookie);
    expect(liste.body.sessions[0].taskId).toBeNull();
  });

  it('avviser økter der sluttid er før starttid', async () => {
    const cookie = await login('ugyldig@eksempel.no');
    const startedAt = Date.now() - 60_000;
    const res = await supertest(server).post('/api/sessions').set('Cookie', cookie).send({
      id: randomUUID(),
      startedAt,
      endedAt: startedAt - 1000,
      durationSeconds: 60,
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('statistikk', () => {
  it('aggregerer summary i databasen (i dag, uke, streak)', async () => {
    const cookie = await login('stats@eksempel.no');
    const nå = Date.now();
    // Tre dager på rad: i dag, i går og i forrige dag (Oslo vintertid: fast UTC+1).
    await supertest(server).post('/api/sessions').set('Cookie', cookie).send(lagØktInput(nå - 30 * 60_000, 1500));
    await supertest(server).post('/api/sessions').set('Cookie', cookie).send(lagØktInput(nå - 24 * 3_600_000 - 30 * 60_000, 900));
    await supertest(server).post('/api/sessions').set('Cookie', cookie).send(lagØktInput(nå - 48 * 3_600_000 - 30 * 60_000, 600));

    const s = await supertest(server).get('/api/stats/summary').set('Cookie', cookie);
    expect(s.statusCode).toBe(200);
    expect(s.body.todaySeconds).toBe(1500);
    expect(s.body.streakDays).toBe(3);
    // ukesummen: alt innenfor mandag–i dag skal være med.
    const iDag = todayInTimezone('Europe/Oslo');
    const forventetUke = mondayOfDateString(iDag) <= iDag ? 1500 + 900 + 600 : 1500;
    expect(s.body.weekSeconds).toBe(forventetUke);
    expect(s.body.bestDay).toEqual({ date: expect.any(String), seconds: 1500 });
  });

  it('daily returnerer kun dager med data, eldst først', async () => {
    const cookie = await login('daglig@eksempel.no');
    await supertest(server).post('/api/sessions').set('Cookie', cookie).send(lagØktInput(Date.now() - 60_000, 300));
    const res = await supertest(server).get('/api/stats/daily').set('Cookie', cookie);
    expect(res.statusCode).toBe(200);
    expect(res.body.days.length).toBeGreaterThanOrEqual(1);
    const forventetDato = todayInTimezone('Europe/Oslo');
    const dag = res.body.days.find((d: { date: string }) => d.date === forventetDato);
    expect(dag).toEqual({ date: forventetDato, totalSeconds: 300, sessionCount: 1 });
  });
});

describe('leaderboard', () => {
  it('krever innlogging', async () => {
    const res = await supertest(server).get('/api/stats/leaderboard');
    expect(res.statusCode).toBe(401);
  });

  it('avviser ugyldige perioder', async () => {
    const cookie = await login('leder-a@eksempel.no');
    const fraTil = await supertest(server)
      .get('/api/stats/leaderboard?from=2026-12-04&to=2026-12-01')
      .set('Cookie', cookie);
    expect(fraTil.statusCode).toBe(400);
    const forLang = await supertest(server)
      .get('/api/stats/leaderboard?from=2026-11-01&to=2026-12-04')
      .set('Cookie', cookie);
    expect(forLang.statusCode).toBe(400);
  });

  it('rangerer alle brukere etter fokustid i perioden, med navn og egen plassering', async () => {
    // Bruker en fast uke tre uker tilbake – der skriver ingen andre tester.
    const iDag = todayInTimezone('Europe/Oslo');
    const mandag = addDaysToDateString(mondayOfDateString(iDag), -21);
    const søndag = addDaysToDateString(mandag, 6);
    // Midt på dagen med fast offset gir riktig lokal dato hele året.
    const kl = (dato: string) => Date.parse(`${dato}T12:00:00+01:00`);

    const cookieA = await login('leder-a@eksempel.no');
    const cookieB = await login('leder-b@eksempel.no');
    await supertest(server).patch('/api/me').set('Cookie', cookieB).send({ displayName: 'Balder' });
    const cookieC = await login('leder-c@eksempel.no');

    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookieA)
      .send(lagØktInput(kl(mandag), 1800));
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookieA)
      .send(lagØktInput(kl(addDaysToDateString(mandag, 1)), 1200));
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookieB)
      .send(lagØktInput(kl(mandag), 4800));
    // Utenfor perioden: skal ikke telle.
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookieC)
      .send(lagØktInput(kl(addDaysToDateString(mandag, 7)), 3600));

    const res = await supertest(server)
      .get(`/api/stats/leaderboard?from=${mandag}&to=${søndag}`)
      .set('Cookie', cookieA);
    expect(res.statusCode).toBe(200);
    expect(res.body.from).toBe(mandag);
    expect(res.body.to).toBe(søndag);

    // Sortert etter tid, navn fra displayName og e-post-prefiks.
    expect(res.body.entries).toHaveLength(2);
    expect(res.body.entries[0]).toMatchObject({
      rank: 1,
      name: 'Balder',
      totalSeconds: 4800,
      sessionCount: 1,
    });
    expect(res.body.entries[1]).toMatchObject({
      rank: 2,
      name: 'leder-a',
      totalSeconds: 3000,
      sessionCount: 2,
    });
    expect(res.body.me).toEqual({ rank: 2, totalSeconds: 3000, sessionCount: 2 });

    // Aldri full e-post-adresse i svaret.
    expect(JSON.stringify(res.body)).not.toContain('eksempel.no');
  });

  it('default er inneværende uke (mandag til i dag)', async () => {
    const cookie = await login('leder-d@eksempel.no');
    const res = await supertest(server).get('/api/stats/leaderboard').set('Cookie', cookie);
    expect(res.statusCode).toBe(200);
    expect(res.body.from).toBe(mondayOfDateString(todayInTimezone('Europe/Oslo')));
    expect(res.body.to).toBe(todayInTimezone('Europe/Oslo'));
    expect(Array.isArray(res.body.entries)).toBe(true);
    expect(res.body.me === null || typeof res.body.me.rank === 'number').toBe(true);
  });
});

describe('eksport og import', () => {
  it('eksporterer all data og gjenoppretter idempotent til SAMME konto', async () => {
    const cookie = await login('eksport@eksempel.no');
    await supertest(server).put('/api/settings').set('Cookie', cookie).send({ focusMinutes: 42 });
    const taskInput = {
      id: randomUUID(),
      title: 'Følg med',
      done: false,
      estimatedPomodoros: 2,
      order: 0,
      createdAt: Date.now(),
    };
    await supertest(server).post('/api/tasks').set('Cookie', cookie).send(taskInput);
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookie)
      .send(lagØktInput(Date.now() - 30 * 60_000, 1200, taskInput.id));

    const eksport = await supertest(server).get('/api/export').set('Cookie', cookie);
    expect(eksport.statusCode).toBe(200);
    expect(eksport.body.app).toBe('focusly');
    expect(eksport.body.user.email).toBe('eksport@eksempel.no');
    expect(eksport.body.tasks).toHaveLength(1);
    expect(eksport.body.sessions).toHaveLength(1);

    // Import til samme konto er idempotent – ingen duplikater.
    const imp = await supertest(server)
      .post('/api/import')
      .set('Cookie', cookie)
      .send(eksport.body);
    expect(imp.statusCode).toBe(200);
    expect(imp.body.imported).toEqual({ tasks: 1, sessions: 1 });
    const oppgaver = await supertest(server).get('/api/tasks').set('Cookie', cookie);
    expect(oppgaver.body.tasks).toHaveLength(1);
    const økter = await supertest(server).get('/api/sessions').set('Cookie', cookie);
    expect(økter.body.sessions).toHaveLength(1);
    const innstillinger = await supertest(server).get('/api/settings').set('Cookie', cookie);
    expect(innstillinger.body.settings.focusMinutes).toBe(42);
  });

  it('importerer data til en annen konto (migrering med nye id-er)', async () => {
    const cookieA = await login('migrfra@eksempel.no');
    const taskInput = {
      id: randomUUID(),
      title: 'Flytt meg',
      done: false,
      estimatedPomodoros: 1,
      order: 0,
      createdAt: Date.now(),
    };
    const taskRes = await supertest(server)
      .post('/api/tasks')
      .set('Cookie', cookieA)
      .send(taskInput);
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookieA)
      .send(lagØktInput(Date.now() - 30 * 60_000, 900, taskInput.id));
    const eksport = await supertest(server).get('/api/export').set('Cookie', cookieA);

    const cookieB = await login('migrtil@eksempel.no');
    const imp = await supertest(server)
      .post('/api/import')
      .set('Cookie', cookieB)
      .send({ ...eksport.body, settings: { focusMinutes: 33 } });
    expect(imp.statusCode).toBe(200);
    expect(imp.body.imported).toEqual({ tasks: 1, sessions: 1 });

    // Oppgaven finnes med ny id, og økten er koblet til den.
    const oppgaver = await supertest(server).get('/api/tasks').set('Cookie', cookieB);
    expect(oppgaver.body.tasks).toHaveLength(1);
    expect(oppgaver.body.tasks[0].title).toBe('Flytt meg');
    expect(oppgaver.body.tasks[0].id).not.toBe(taskInput.id);
    const økter = await supertest(server).get('/api/sessions').set('Cookie', cookieB);
    expect(økter.body.sessions).toHaveLength(1);
    expect(økter.body.sessions[0].taskId).toBe(oppgaver.body.tasks[0].id);
    const innstillinger = await supertest(server).get('/api/settings').set('Cookie', cookieB);
    expect(innstillinger.body.settings.focusMinutes).toBe(33);
  });
});

describe('konto-sletting (GDPR)', () => {
  it('sletter brukeren, dataene og sesjonen', async () => {
    const cookie = await login('slettmeg@eksempel.no');
    await supertest(server)
      .post('/api/tasks')
      .set('Cookie', cookie)
      .send({ id: randomUUID(), title: 'Bort', done: false, order: 0, createdAt: Date.now() });
    await supertest(server)
      .post('/api/sessions')
      .set('Cookie', cookie)
      .send(lagØktInput(Date.now() - 30 * 60_000, 300));

    const res = await supertest(server).delete('/api/me').set('Cookie', cookie);
    expect(res.statusCode).toBe(204);

    const etter = await supertest(server).get('/api/me').set('Cookie', cookie);
    expect(etter.statusCode).toBe(401);
  });
});
