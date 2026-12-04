/**
 * Diagnostikk: laster appen i headless Chrome og fanger konsollfeil,
 * DOM-tilstand og synlige tekster. Kjøres med: node scripts/diagnose.mjs
 *
 * Appen krever innlogging – skriptet henter derfor først en sesjonscookie
 * direkte fra API-et (engongskoden leses fra serverloggen i dev-modus).
 * Er backenden nede, sjekkes i stedet at innloggingssiden rendrer.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const URL = process.env.FOCUSLY_URL ?? 'http://localhost:5173/';
const API = 'http://127.0.0.1:4000';
const SERVER_LOG = process.env.FOCUSLY_SERVER_LOG ?? 'C:/Users/andre/AppData/Local/Temp/opencode/focusly-server.log';

/** Logger inn via API-et og returnerer sesjonscookien (eller null om backend er nede). */
async function hentSesjonscookie() {
  try {
    const email = `diagnose-${Date.now()}@focusly.dev`;
    await fetch(`${API}/api/auth/request-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const logg = readFileSync(SERVER_LOG, 'utf8');
    const re = new RegExp(`innloggingskode[^]*?for ${email.replace(/[.@]/g, (c) => `\\${c}`)}: (\\d{6})`, 'g');
    let kode = null;
    for (const m of logg.matchAll(re)) kode = m[1];
    if (kode == null) return null;
    const res = await fetch(`${API}/api/auth/verify-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code: kode }),
    });
    const setCookie = res.headers.getSetCookie?.()[0] ?? res.headers.get('set-cookie');
    if (setCookie == null) return null;
    const verdi = setCookie.split(';')[0].split('=')[1];
    return verdi != null ? { name: 'focusly_session', value: verdi, url: 'http://localhost:4000' } : null;
  } catch {
    return null;
  }
}

const sesjon = await hentSesjonscookie();

/** Kjør ett scenario og returner rapporten. */
async function runScenario(browser, name, seedStorage, medSesjon = true) {
  const context = await browser.newContext();
  if (medSesjon && sesjon != null) {
    await context.addCookies([sesjon]);
  }
  const page = await context.newPage();
  const consoleMessages = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(`${err.name}: ${err.message}\n${(err.stack ?? '').split('\n').slice(0, 6).join('\n')}`);
  });

  if (seedStorage) {
    await page.addInitScript((seed) => {
      for (const [key, value] of Object.entries(seed)) {
        window.localStorage.setItem(key, value);
      }
    }, seedStorage);
  }

  await page.goto(URL, { waitUntil: 'networkidle', timeout: 120000 }).catch((err) => {
    pageErrors.push(`goto: ${err.message}`);
  });
  await page.waitForTimeout(1500);

  const state = await page.evaluate(() => {
    const root = document.getElementById('root');
    const html = document.documentElement;
    const body = document.body;
    return {
      rootChildren: root ? root.children.length : -1,
      rootHtmlLength: root ? root.innerHTML.length : -1,
      htmlClass: html.className,
      colorScheme: html.style.colorScheme,
      bodyBg: getComputedStyle(body).backgroundColor,
      bodyText: body.innerText.slice(0, 400),
      overlayCount: document.querySelectorAll('vite-error-overlay').length,
      title: document.title,
    };
  });

  console.log(`\n===== ${name} =====`);
  console.log(JSON.stringify(state, null, 2));
  if (consoleMessages.length > 0) {
    console.log('--- console ---');
    for (const m of consoleMessages.slice(0, 15)) console.log(m);
  }
  if (pageErrors.length > 0) {
    console.log('--- page errors ---');
    for (const e of pageErrors) console.log(e);
  }

  await context.close();
  return pageErrors.length === 0 && state.rootChildren > 0;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });

// Scenario 0: uten sesjonscookie vises innloggingssiden (AuthGate).
await runScenario(browser, 'Uten sesjon (forventet innloggingsside)', null, false);

if (sesjon == null) {
  console.log('\nBackend på 127.0.0.1:4000 svarer ikke – innloggede scenarioer hoppes over.');
  await browser.close();
  console.log('\nDiagnose ferdig.');
  process.exit(0);
}

// Scenario 1: helt ren profil (ingen lagret tilstand).
await runScenario(browser, 'Ren profil', null);

// Scenario 2: timer "running" med sluttid i fortiden (økt fullførte mens siden var lukket).
const now = Date.now();
const staleTimer = {
  state: {
    mode: 'focus',
    status: 'running',
    endsAt: now - 60 * 60 * 1000,
    remainingMs: 0,
    plannedMs: 1500000,
    completedFocusSessions: 2,
    focusMsAccum: 0,
    segmentStart: now - 90 * 60 * 1000,
    sessionStart: now - 90 * 60 * 1000,
  },
  version: 0,
};
await runScenario(browser, 'Gammel løpende økt (recovery)', {
  'focusly:timer': JSON.stringify(staleTimer),
});

// Scenario 3: ødelagt/ukjent bakgrunns-id i innstillingene.
await runScenario(browser, 'Ukjent bakgrunn', {
  'focusly:settings': JSON.stringify({
    state: { settings: { theme: 'dark', background: 'solid:#000000', focusMinutes: 25 } },
    version: 0,
  }),
});

// Scenario 4: interaksjoner – start timer, legg til oppgave, besøk statistikk,
// åpne innstillinger/lydmikser/bakgrunnsvælger.
{
  const context = await browser.newContext();
  if (sesjon != null) {
    await context.addCookies([sesjon]);
  }
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });

  await page.getByRole('button', { name: 'Legg til oppgave' }).waitFor({ timeout: 5000 }).catch(() => {});
  await page.locator('#new-task').fill('Skrive rapport');
  await page.getByRole('button', { name: 'Legg til oppgave' }).click();
  const taskVisible = await page.getByText('Skrive rapport').isVisible().catch(() => false);

  await page.getByRole('button', { name: /^Start$/ }).click();
  await page.waitForTimeout(1200);
  const titleWhileRunning = await page.title();

  await page.getByRole('button', { name: 'Statistikk' }).click().catch(async () => {
    // Fall tilbake til teksten som faktisk brukes i navigasjonen.
    await page.getByText('statistikk', { exact: false }).first().click();
  });
  await page.waitForTimeout(2500); // lat last av StatsPage + recharts
  const statsText = await page.evaluate(() => document.body.innerText.slice(0, 500));
  const statsRendered = /streak|varighet|denne uken/i.test(statsText);

  const modalLabels = [];
  for (const name of ['Innstillinger', 'Lyd', 'Bakgrunn']) {
    const button = page.getByRole('button', { name }).first();
    const found = await button.isVisible().catch(() => false);
    if (found) {
      await button.click();
      await page.waitForTimeout(400);
      modalLabels.push(name);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
  }

  console.log('\n===== Interaksjoner =====');
  console.log(JSON.stringify({ taskVisible, titleWhileRunning, statsRendered, openedPanels: modalLabels }, null, 2));
  if (consoleErrors.length > 0) {
    console.log('--- console errors ---');
    for (const e of consoleErrors.slice(0, 10)) console.log(e);
  }
  if (pageErrors.length > 0) {
    console.log('--- page errors ---');
    for (const e of pageErrors.slice(0, 10)) console.log(e);
  }
  await context.close();
}

await browser.close();
console.log('\nDiagnose ferdig.');
