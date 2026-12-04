# Focusly

En rolig pomodoro- og fokusapp med oppgaveliste, atmosfære og statistikk over arbeidtiden din – inspirert av Flocus, men bygget fra bunnen av med egen kode, egne SVG-bakgrunner og prosedyrisk genererte lyder.

Dataene dine lagres på kontoen din (passordløs e-postinnlogging), slik at økter, oppgaver og innstillinger følger deg på tvers av enheter. Mist du nettet midt i en økt, ligger endringene trygt i en lokal kø som sender seg selv når serveren er tilbake.

## Kjør prosjektet

Appen består av en frontend (Vite + React) og en backend (Fastify + PostgreSQL).

```bash
# 1. Database (krever Docker)
docker compose up -d        # postgres:16 på localhost:5432

# 2. Backend
cd server
cp .env.example .env        # juster gjerne rate-limit osv.
npm install
npm run migrate            # kjør databasemigrasjoner
npm run dev                 # API på http://localhost:4000

# 3. Frontend (ny terminal, i rotmappen)
cp .env.example .env        # VITE_API_URL=http://localhost:4000
npm install
npm run dev                 # app på http://localhost:5173
```

I utvikling uten `RESEND_API_KEY` logges engangskoden til serverkonsollen (og loggfilen) i stedet for å sendes på e-post. Med en Resend-nøkkel i `server/.env` sendes ekte e-post. Merk gratisplanen til Resend: uten verifisert avsenderdomene kan den **kun sende til adressen kontoen er registrert med** – vil du logge inn med andre adresser, verifiser et domene i Resend.

> **Prosjektet på en nettverksstasjon (f.eks. `T:`)?** Filovervåking (`fs.watch`) virker ikke over WebDAV-/SMB-andeler, så `tsx watch` krasjer der ved oppstart. Bruk `npm run dev:nowatch` i `server/` i stedet – samme API, bare uten varm omstart ved kodeendringer. Vite er allerede satt til polling i `vite.config.ts` (`server.watch.usePolling`), så `npm run dev` i rota virker som normalt. Regn med tregere oppstart når Node/Vite laster tusenvis av filer fra andelen; er det til plage, kjør en lokal kopi og synkroniser.

## Kjør appen på nettet (Render + Neon – gratis)

I produksjon server **én** Node-tjeneste alt fra samme opphav: `/api/*` kjøres av Fastify, og resten er den bygde frontenden (SPA) – ingen CORS- eller cookie-krangler. `Dockerfile` i rota bygger hele greia.

1. **Kode**: lag et *privat* GitHub-repo og push dette prosjektet (`.gitignore` holder nøkler og bygg utenfor).
2. **Database**: lag prosjekt på [neon.com](https://neon.com) (gratis: 1 GB) og kopier **pooled** connection string (`postgresql://…neon.tech/…?sslmode=require`) – den skal bli `DATABASE_URL`. Migreringene kjører automatisk ved oppstart (`RUN_MIGRATIONS=true`).
3. **Hosting**: på [render.com](https://render.com): *New → Web Service* → koble til GitHub-repoet. Render gjenkjenner Dockerfile. Velg region **Frankfurt** (nærmest Norge) og *Free*-planen.
4. **Miljøvariabler** (Render → Environment):

   | Variabel | Verdi |
   |---|---|
   | `DATABASE_URL` | connection string fra Neon |
   | `COOKIE_SECURE` | `true` |
   | `TRUST_PROXY` | `true` |
   | `FRONTEND_ORIGINS` | `https://<tjenestens-navn>.onrender.com` |
   | `RESEND_API_KEY` | ny nøkkel fra Resend (roter den gamle!) |

   `PORT` og `HOST` ordnes av Render/Docker; `NODE_ENV` settes til `production` i imaget.
5. Appen ligger på `https://<tjenestens-navn>.onrender.com` – logg inn som vanlig; koden kommer på e-post.

**Gratisplanenes prislapp:** Render-tjenesten sovner etter 15 min uten trafikk, så den *første* sideåpningen etter en pause kan ta ~30–60 s (deretter alt kjapt). Neon våkner på noen få sekunder. Vil du slippe venting, koster alltid-på fra $7/mnd på Render – uten noen kodeendringer.

```bash
npm test                    # frontend-enhetstester (Vitest)
npm run build               # typecheck + produksjonsbygg
npm run diagnose            # røyktest i headless Chrome
node scripts/e2e-login.mjs   # full E2E: innlogging → sync → utlogging → re-innlogging
cd server && npm test       # API-tester (Vitest + Supertest mot en ekte test-DB)
```

## Funksjoner

### Konto og synkronisering
- **Passordløs innlogging**: skriv e-posten din, få en 6-sifret engangskode (gyldig i 10 min), så er du innlogget. Ingen passord å huske.
- **Sesjon i httpOnly-cookie** (30 dager, forlenges ved bruk) – dataene lagres på serveren per konto og følger deg på tvers av enheter og nettlesere.
- **Offline-kø (outbox)**: alle endringer (oppgaver, innstillinger, økter) legges i en idempotent lokal kø og sendes så snart serveren er innen rekkevidde. Ferdige fokusøkter som ble til mens du var offline, kommer aldri bort.
- **GDPR**: slett kontoen og alt innholdet direkte fra API-et; alle spor i nettleseren nullstilles ved utlogging.

### Timer
- Tre moduser: **Fokus** (25 min), **Kort pause** (5 min) og **Lang pause** (15 min) – alle justerbare 1–180 min.
- Start, pause, nullstill og hopp over; juster gjenstående tid med **±5 min** midt i en økt.
- Nøyaktig i bakgrunnsfaner: økten lagres som et absolutt slutt-tidsstempel (`endsAt`), ikke intervalltelling. Klarer nettleseren å strupe fanen, tar timeren igjen det tappede når den tikker igjen – og økter som fullføres mens fanen er skjult, logges med riktig varighet.
- **Gjenoppretting**: last siden på nytt midt i en økt, og timeren fortsetter der den var. Ble økten ferdig mens siden var lukket, logges den automatisk i historikken.
- Gjenstående tid vises i fanetittelen (f.eks. `24:13 – Fokus`).
- Lydvarsel (prosedyrisk klokkespill) og nettleservarsel (Notification API) når en økt er ferdig.
- Valgfri autostart av pauser og neste fokusøkt; lang pause hver N. fullførte økt (standard 4).

### Historikk og statistikk
- Hver fokusøkt logges med start, slutt og faktisk varighet – avbrutte økter lagrer tiden som faktisk ble brukt. Pauser teller aldri.
- Statistikk-side med timer **i dag / denne uken / denne måneden**, stolpediagram (siste 7 eller 30 dager, Recharts), kalender-heatmap à la GitHub, streak, gjennomsnitt per aktiv dag og beste dag.
- Daglig timegoal med fremdriftsring.
- Manuell legg til / rediger / slett økter (glemte du å starte timeren?).
- Eksport og import av historikken som **JSON** eller **CSV**.

### Oppgaveliste
- Legg til, huk av, rediger, slett og sorter med dra-og-slipp.
- Velg aktiv oppgave – fokustiden knyttes til den og summeres per oppgave.
- Estimert antall pomodoroer per oppgave.

### Atmosfære
- Seks håndlagede SVG-bakgrunner i `/public/backgrounds` + ensfarget bakgrunn i valgfri farge.
- Glassmorfisme-paneler med backdrop-blur, avrundede hjørner og myke skygger.
- Ambient-lyder **regnes ut i sanntid** med Web Audio API (regn, kafé, bølger, brunt støy) – bland flere fritt, volum per lyd og master-volum. Ingen lydfiler, 100 % royalty-fritt.
- Zen-modus (skjuler alt unntatt timeren), fullskjerm, og lys/mørk modus.

### Annet
- Responsiv (mobil/nettbrett/desktop), PWA med offline-støtte (`vite-plugin-pwa`), ARIA-labels, synlig fokusmarkering og tastatursnarveier:
  - `Space` – start/pause · `R` – nullstill · `S` – hopp over · `Esc` – avslutt zen/lukk paneler

## Teknisk stack

**Frontend:** Vite + React + TypeScript · Tailwind CSS 4 · Zustand (lokalt speil av serverdata) · TanStack Query (serverstatistikk) · Recharts · date-fns · Vitest

**Backend (i `server/`):** Node.js + Fastify · PostgreSQL + Drizzle ORM (migrasjoner) · Zod (delte skjemaer) · Resend (e-post) · Vitest + Supertest

### Mappestruktur

```
shared/            Én kilde for typer: Zod-skjemaer + konstanter (brukes av server OG frontend)
server/
  src/
    app.ts         CORS, sikkerhetsheadere, rate-limit, feilhåndtering
    auth/          engangskoder (hash + TTL), sesjoner, e-post, /api/auth-ruter
    routes/        beskyttede ruter: /me, /settings, /tasks, /sessions, /stats, /export, /import
    db/            Drizzle-skjema (users, login_codes, sessions, oauth_accounts, settings, tasks, focus_sessions)
    lib/           tidssonehjelpere (local_date), sammendrag av statistikk
  drizzle/         genererte SQL-migrasjoner
src/
  components/      UI-komponenter (Timer, TaskList, StatCards, SettingsModal, AuthGate, …)
  pages/           MainPage, StatsPage og LoginPage
  store/          Zustand-butikker: auth, timer, settings, sessions, tasks, ui
  lib/             api.ts (typet klient), outbox.ts (offline-kø), sync.ts (hydrering),
                   stats.ts, timer.ts, time.ts, csv.ts, audio.ts
  hooks/          useTimerEngine (tikking), useHotkeys, useDocumentTitle
scripts/           diagnose.mjs (røyktest) og e2e-login.mjs (innloggings-E2E)
```

### Datamodell og synkronisering

Serveren eier sannheten: brukere, innstillinger, oppgaver og fokusøkter ligger i Postgres, og alle spørringer er filtrert på den innloggede brukeren. Hver økt lagres med `local_date` beregnet i **brukerens tidssone** (IANA), slik at «i dag» og streaken stemmer uansett hvor du reiser.

Fronten bruker fortsatt zustand-butikker som et umiddelbart speil (optimalistiske oppdateringer, ingen venting på nettverket), men hver mutasjon legges samtidig i `outbox.ts`:

- Oppføringer er idempotente (upsert/sletting på fast UUID) og dedupliseres per nøkkel – siste endring vinner.
- Køen sender seg selv ved neste ledighet (debounce, `online`-event, synlighetsendring og 30-sekundersintervall).
- Ved innlogging hentes alt på nytt fra serveren og flettes med det som fortsatt ligger i køen.
- Statistikk-siden henter ferdig aggregerte tall fra serveren (`/api/stats/daily` og `/api/stats/summary`) – klienten slipper å laste ned hele økthistorikken for å regne ut summer.

Timerens løpende tilstand (gjenstående tid, slutt-tidsstempel) forblir derimot **kun lokal**: den er knyttet til nettleseren og rehydreres der, mens ferdige økter sendes til serveren idempotent.

### Nøyaktighet i bakgrunnen

`useTimerStore` holder `endsAt` (absolutt slutt-tidsstempel). Visningen beregner `endsAt - Date.now()` hvert minsteuttick, og `tick()` fullfører økten når nåtiden passerer `endsAt` – derfor blir timeren nøyaktig uansett hvor mye nettleseren struper bakgrunnsfaner, og historikken får riktig varighet selv om fullføringen registreres sent.

## Tester

```bash
npm test            # frontend: statistikk, timer-logikk, tidsformatering, CSV/JSON-rundtur
cd server && npm test   # API: auth-flyt, rate-limit, eierskap, tidssoner, eksport/import, GDPR
```

API-testene kjører mot en ekte Postgres (`focusly_test`, opprettes automatisk) og dekker blant annet: engangs­kode­flyten med lockout etter 5 feilforsøk, cookie-flagg, isolering mellom kontoer, idempotente opplastinger, `local_date`-beregning på tvers av tidssoner (vinter-/sommertid rundt midnatt), streak/statistikk-aggregater i DB, CSRF-vern mot fremmed Origin og CORS-preflight.

### Diagnose i nettleser

`npm run diagnose` laster appen i headless Chrome og sjekker at den faktisk rendrer – inkludert gjenoppretting av en timer som løp ferdig mens siden var lukket, og en interaksjonstur (oppgave, timer, statistikk, paneler). Skriptet logger inn via API-et automatisk; er backenden nede, verifiseres i stedet at innloggingssiden vises.

`node scripts/e2e-login.mjs` går hele bruksreisen i headless Chrome: e-post → engangskode (hentes fra serverloggen i dev) → app-last, oppgave, statistikk med serveraggregater, manuell økt, utlogging, og re-innlogging på en «ny enhet» der dataene skal følge med. **Krever at backenden kjører i dev-mailer-modus** (uten `RESEND_API_KEY`) – med Resend aktiv sendes koder på e-post, og gratisplanen avviser test-adressene.

## Kreditering

Appen er inspirert av Flocus (app.flocus.com), men all kode, alle ikoner, alle bakgrunner og alle lyder i Focusly er laget fra bunnen av for dette prosjektet. Ingen Flocus-materiale er brukt.
