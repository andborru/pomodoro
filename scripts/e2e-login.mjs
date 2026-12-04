/**
 * E2E-røyktest for innloggingsflyten (headless Chrome + Playwright).
 *
 * Forutsetninger:
 *   - Frontend dev-server på http://localhost:5173
 *   - Backend dev-server på http://localhost:4000
 *   - Backend uten RESEND_API_KEY (dev-mailer): koden leses fra serverloggen.
 *     Med Resend aktiv sendes koder på e-post, og gratisplanen uten verifisert
 *     domene avviser test-adressene her (403) – da stopper testen tidlig.
 *   - Server-logg: FOCUSLY_SERVER_LOG (standard: temp/focusly-server.log)
 *
 * Kjøres: node scripts/e2e-login.mjs
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const URL = process.env.FOCUSLY_URL ?? 'http://localhost:5173/';
const SERVER_LOG = process.env.FOCUSLY_SERVER_LOG ?? 'C:/Users/andre/AppData/Local/Temp/opencode/focusly-server.log';
const EMAIL = `e2e-${Date.now()}@focusly.dev`;

let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? '  ✓' : '  ✗ FEIL'}  ${name}${extra ? ` – ${extra}` : ''}`);
  if (!ok) failures++;
}

/** Henter siste innloggingskode for en e-post fra serverloggen. */
function kodeFraLogg(email) {
  const text = readFileSync(SERVER_LOG, 'utf8');
  const re = new RegExp(`innloggingskode[^]*?for ${email.replace(/[.@]/g, (c) => `\\${c}`)}: (\\d{6})`, 'g');
  let siste = null;
  for (const match of text.matchAll(re)) siste = match[1];
  return siste;
}

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
const feil = [];
page.on('pageerror', (err) => feil.push(`${err.name}: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') feil.push(`console.error: ${msg.text()}`);
});

console.log(`\n== Focusly E2E – ${EMAIL} ==`);

/* --- 1. Innloggingssiden vises --- */
// 120 s: kald første lasting over nettverksstasjon kan være treg (Vite transformerer modulene).
await page.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });
await page.waitForTimeout(1200);
check('innloggingssiden vises', await page.getByRole('heading', { name: 'Logg inn med e-post' }).isVisible());

/* --- 2. Ugyldig e-post blokkeres av skjemaet (native validering) --- */
const emailInput = page.getByLabel('E-postadresse');
await emailInput.fill('ikke-en-epost');
await emailInput.press('Enter');
await page.waitForTimeout(600);
check('blir på innlogging ved ugyldig e-post', await page.getByRole('heading', { name: 'Logg inn med e-post' }).isVisible());

/* --- 3. Be om kode --- */
await emailInput.fill(EMAIL);
await emailInput.press('Enter');
const kodeSteg = page.getByRole('heading', { name: 'Skriv inn koden' });
await kodeSteg.waitFor({ timeout: 20000 }).catch(() => {});
check('kode-steg vises', await kodeSteg.isVisible());
check(
  'nedtelling for ny kode vises',
  await page.getByText(/Ny kode om \d+ s/).waitFor({ timeout: 5000 }).then(() => true, () => false),
);

if (!(await kodeSteg.isVisible())) {
  console.log('\nKode-steget kom aldri frem – /api/auth/request-code feilet mest sannsynlig.');
  console.log('Med RESEND_API_KEY satt kan Resend avvise test-adresser (gratisplanen sender kun til kontoens');
  console.log('egen adresse). E2E krever dev-mailer: start serveren uten RESEND_API_KEY og prøv igjen.');
  await browser.close();
  process.exit(1);
}

/* --- 4. Feil kode gir feilmelding --- */
await page.getByLabel('Engangskode').fill('000000');
await page.getByRole('button', { name: 'Logg inn' }).click();
await page.waitForTimeout(1200);
check('feilmelding ved feil kode', await page.locator('[role="alert"]').first().isVisible());

/* --- 5. Riktig kode fra serverloggen --- */
const kode = kodeFraLogg(EMAIL);
check('kode fanget opp fra serverloggen', kode != null, `kode=${kode}`);
if (kode == null) {
  console.log('\nFant ingen kode i serverloggen. E2E krever dev-mailer (server uten RESEND_API_KEY),');
  console.log('slik at engangskodene skrives til loggen i stedet for å sendes på e-post.');
  await browser.close();
  process.exit(1);
}
await page.getByLabel('Engangskode').fill(kode);
await page.getByRole('button', { name: 'Logg inn' }).click();
await page.waitForTimeout(2500);
check('app-last etter innlogging', await page.getByRole('heading', { name: 'Oppgaver' }).isVisible());
check('e-post vises i topplinja', await page.getByText(EMAIL).isVisible());

/* --- 6. Oppgave legges til og synkroniseres --- */
await page.getByLabel('Ny oppgave').fill('E2E-oppgave');
await page.getByLabel('Legg til oppgave').click();
await page.waitForTimeout(800);
check('oppgaven vises', await page.getByText('E2E-oppgave').isVisible());
await page.getByRole('checkbox', { name: /Merk E2E-oppgave/ }).click();
await page.waitForTimeout(800);

/* --- 7. Statistikksiden henter serverdata --- */
await page.getByRole('button', { name: 'Statistikk' }).click();
await page.waitForTimeout(2500);
const oppsummering = page.locator('[aria-label="Oppsummering"]');
check('statistikk-siden vises', await oppsummering.isVisible());
check('historikk-seksjonen vises', await page.locator('[aria-label="Økthistorikk"]').isVisible());

/* --- 8. Manuell økt legges til --- */
await page.getByRole('button', { name: 'Legg til økt' }).click();
await page.waitForTimeout(400);
await page.getByLabel('Varighet (min)').fill('25');
await page.getByRole('button', { name: 'Lagre' }).click();
await page.waitForTimeout(2000);
check('øyen vises i historikken', await page.locator('[aria-label="Økthistorikk"]').getByText('25 min').first().isVisible());
check('statistikk-kort har data', await oppsummering.getByText('25 min').first().isVisible());

/* --- 9. Utlogging --- */
await page.getByRole('button', { name: 'Logg ut' }).click();
await page.waitForTimeout(1500);
check('tilbake til innloggingssiden', await page.getByRole('heading', { name: 'Logg inn med e-post' }).isVisible());

/* --- 10. Innloggingsøkten huskes: ny kontekst = ny enhet --- */
const context2 = await browser.newContext();
const page2 = await context2.newPage();
await page2.goto(URL, { waitUntil: 'networkidle', timeout: 120000 });
await page2.waitForTimeout(1500);
check('ny enhet må logge inn på nytt', await page2.getByRole('heading', { name: 'Logg inn med e-post' }).isVisible());

/* --- 11. Samme kontekst igjen: cookie gjør at appen fortsatt virker etter re-login --- */
await page2.getByLabel('E-postadresse').fill(EMAIL);
await page2.getByLabel('E-postadresse').press('Enter');
await page2.waitForTimeout(1500);
const kode2 = kodeFraLogg(EMAIL);
if (kode2 == null) {
  console.log('\nFant ingen kode for re-innloggingen i serverloggen – avbryter.');
  await browser.close();
  process.exit(1);
}
await page2.getByLabel('Engangskode').fill(kode2);
await page2.getByRole('button', { name: 'Logg inn' }).click();
await page2.waitForTimeout(2500);
check('innlogging på «ny enhet» lykkes', await page2.getByRole('heading', { name: 'Oppgaver' }).isVisible());
check('oppgaven fulgte med fra serveren', await page2.getByText('E2E-oppgave').isVisible());
const huket = await page2.getByRole('checkbox', { name: /Merk E2E-oppgave som (ikke )?fullført/ }).getAttribute('aria-checked');
check('avkrysset oppgave er synkronisert', huket === 'true', `aria-checked=${huket}`);

/* --- Konsollfeil --- */
// 401 er forventet under flyten (ingen sesjon ved oppstart, feil kode, ny enhet):
// nettleseren logger alle HTTP-feilsvar som ressurs-feil. Bare reelle JS-feil
// og uventede HTTP-statuskoder er interessante.
const relevante = feil.filter(
  (m) =>
    !m.includes('favicon') &&
    !(m.includes('Failed to load resource') && /\b(401|429)\b/.test(m)),
);
check('ingen konsoll-/sidefeil', relevante.length === 0, relevante.slice(0, 3).join(' | ') || '');

await browser.close();
console.log(failures === 0 ? '\nALLE E2E-STEG GRØNNE ✓' : `\n${failures} E2E-STEG FEILET`);
process.exit(failures === 0 ? 0 : 1);
