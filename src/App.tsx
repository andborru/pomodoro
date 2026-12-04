import { useEffect, lazy, Suspense } from 'react';
import { useSettingsStore } from './store/useSettingsStore';
import { useUiStore } from './store/useUiStore';
import { useTimerEngine } from './hooks/useTimerEngine';
import { useHotkeys } from './hooks/useHotkeys';
import { useDocumentTitle } from './hooks/useDocumentTitle';
import { BackgroundLayer } from './components/BackgroundLayer';
import { TopBar } from './components/TopBar';
import { AuthGate } from './components/AuthGate';
import { SettingsModal } from './components/SettingsModal';
import { SoundMixer } from './components/SoundMixer';
import { BackgroundPicker } from './components/BackgroundPicker';
import { MainPage } from './pages/MainPage';

// Lastes lat: drar recharts + d3 ut av hoved-bunten, slik at timer-siden
// blir raskere å åpne første gang.
const StatsPage = lazy(async () => ({ default: (await import('./pages/StatsPage')).StatsPage }));

export default function App() {
  const theme = useSettingsStore((s) => s.settings.theme);
  const page = useUiStore((s) => s.page);
  const zenMode = useUiStore((s) => s.zenMode);
  const setZen = useUiStore((s) => s.setZen);

  useTimerEngine();
  useHotkeys();
  useDocumentTitle();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  return (
    <div className="flex h-full flex-col text-slate-900 dark:text-slate-100">
      <BackgroundLayer />

      <div className="relative z-10 flex min-h-full flex-1 flex-col">
        <AuthGate>
          {!zenMode && <TopBar />}
          <main className="flex flex-1 flex-col justify-center">
            {page === 'stats' ? (
              <Suspense fallback={<div className="p-8 text-center text-sm opacity-60">Laster statistikk …</div>}>
                <StatsPage />
              </Suspense>
            ) : (
              <MainPage />
            )}
          </main>

          {zenMode && (
            <button
              type="button"
              onClick={() => setZen(false)}
              className="mx-auto mb-6 rounded-full bg-white/10 px-4 py-2 text-xs font-medium opacity-60 transition hover:opacity-100"
            >
              Avslutt zen-modus (Esc)
            </button>
          )}

          <SettingsModal />
          <SoundMixer />
          <BackgroundPicker />
        </AuthGate>
      </div>
    </div>
  );
}
