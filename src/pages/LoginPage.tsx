import { useEffect, useState, type FormEvent } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { api, ApiError } from '../lib/api';
import { FocuslyLogo } from '../components/icons';

/** Sekunder før «Send ny kode» blir tilgjengelig igjen. */
const RESEND_COOLDOWN_SECONDS = 45;

export function LoginPage() {
  const status = useAuthStore((s) => s.status);
  const init = useAuthStore((s) => s.init);
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Nedtelling for «send ny kode».
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const requestCode = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api.requestCode(email);
      setStep('code');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Noe gikk galt. Prøv igjen.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await login(email, code);
      // AuthGate tar over og viser appen.
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Noe gikk galt. Prøv igjen.');
      setBusy(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (busy) return;
    if (step === 'email') void requestCode();
    else void verify();
  };

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="glass w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <FocuslyLogo size={36} />
          <div>
            <p className="text-xl font-semibold leading-none tracking-tight">Focusly</p>
            <p className="text-xs opacity-60">fokus · oppgaver · ro</p>
          </div>
        </div>

        {status === 'offline' && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-400/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
          >
            <span>Klarte ikke å nå serveren.</span>
            <button
              type="button"
              onClick={() => void init()}
              className="font-medium underline underline-offset-2"
            >
              Prøv igjen
            </button>
          </div>
        )}

        {step === 'email' ? (
          <>
            <h1 className="text-lg font-semibold">Logg inn med e-post</h1>
            <p className="mt-1 text-sm opacity-70">
              Vi sender en engangskode – ingen passord å huske. Dine økter og oppgaver følger
              kontoen din på tvers av enheter.
            </p>
            <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="opacity-70">E-postadresse</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="deg@example.com"
                  required
                  autoFocus
                  className="rounded-xl bg-white/45 px-3 py-2.5 outline-none placeholder:text-slate-400 dark:bg-slate-950/35"
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-amber-300">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy || email.trim().length === 0}
                className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {busy ? 'Sender kode …' : 'Send innloggingskode'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold">Skriv inn koden</h1>
            <p className="mt-1 text-sm opacity-70">
              Vi sendte en 6-sifret kode til <span className="font-medium">{email}</span>. Den er
              gyldig i 10 minutter.
            </p>
            <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="opacity-70">Engangskode</span>
                <input
                  type="text"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  required
                  autoFocus
                  className="w-full rounded-xl bg-white/45 px-3 py-2.5 text-center text-2xl font-semibold tabular-nums tracking-[0.5em] outline-none placeholder:text-slate-400 dark:bg-slate-950/35"
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-amber-300">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className="rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {busy ? 'Logger inn …' : 'Logg inn'}
              </button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setCode('');
                    setError(null);
                    setCooldown(0);
                  }}
                  className="opacity-70 underline underline-offset-2 transition hover:opacity-100"
                >
                  Bytt e-post
                </button>
                {cooldown > 0 ? (
                  <span className="opacity-50" aria-live="polite">
                    Ny kode om {cooldown} s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void requestCode()}
                    disabled={busy}
                    className="opacity-70 underline underline-offset-2 transition hover:opacity-100 disabled:opacity-40"
                  >
                    Send ny kode
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
