import { useUiStore } from '../store/useUiStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useAuthStore } from '../store/useAuthStore';
import { IconButton } from './IconButton';
import {
  ChartIcon,
  FocuslyLogo,
  ImageIcon,
  LogoutIcon,
  MaximizeIcon,
  MoonIcon,
  SlidersIcon,
  SpeakerIcon,
  SunIcon,
  ZenIcon,
} from './icons';
import { toggleFullscreen } from '../lib/fullscreen';

export function TopBar() {
  const page = useUiStore((s) => s.page);
  const setPage = useUiStore((s) => s.setPage);
  const openModal = useUiStore((s) => s.openModal);
  const toggleZen = useUiStore((s) => s.toggleZen);
  const theme = useSettingsStore((s) => s.settings.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const email = useAuthStore((s) => s.user?.email ?? '');
  const logout = useAuthStore((s) => s.logout);

  return (
    <header className="flex items-center justify-between gap-2 px-4 py-3 sm:px-6">
      <div className="flex items-center gap-2.5">
        <FocuslyLogo size={30} />
        <div>
          <p className="text-lg font-semibold leading-none tracking-tight">Focusly</p>
          <p className="text-[11px] leading-tight opacity-60">fokus · oppgaver · ro</p>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-2">
        {email.length > 0 && (
          <span
            className="hidden max-w-40 truncate text-xs opacity-70 md:block"
            title={email}
            aria-label={`Innlogget som ${email}`}
          >
            {email}
          </span>
        )}
        <nav aria-label="Hovedmeny" className="glass flex items-center gap-0.5 rounded-full p-1 sm:gap-1">
        <IconButton
          label="Statistikk"
          active={page === 'stats'}
          onClick={() => setPage(page === 'stats' ? 'main' : 'stats')}
        >
          <ChartIcon />
        </IconButton>
        <IconButton label="Lyder" onClick={() => openModal('sounds')}>
          <SpeakerIcon />
        </IconButton>
        <IconButton label="Bakgrunn" onClick={() => openModal('backgrounds')}>
          <ImageIcon />
        </IconButton>
        <IconButton
          label={theme === 'dark' ? 'Bytt til lys modus' : 'Bytt til mørk modus'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </IconButton>
        <IconButton label="Zen-modus (Z)" onClick={toggleZen}>
          <ZenIcon />
        </IconButton>
        <IconButton label="Fullskjerm (F)" onClick={toggleFullscreen}>
          <MaximizeIcon />
        </IconButton>
        <IconButton label="Innstillinger" onClick={() => openModal('settings')}>
          <SlidersIcon />
        </IconButton>
        <IconButton label="Logg ut" onClick={() => void logout()}>
          <LogoutIcon />
        </IconButton>
      </nav>
      </div>
    </header>
  );
}
