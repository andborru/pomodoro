import { useState, type ReactNode } from 'react';
import { Modal } from './Modal';
import { Toggle } from './Toggle';
import { useUiStore } from '../store/useUiStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimerStore } from '../store/useTimerStore';
import {
  MAX_MINUTES,
  MAX_SESSIONS_BEFORE_LONG,
  MIN_MINUTES,
  MIN_SESSIONS_BEFORE_LONG,
} from '../lib/timer';
import {
  notificationPermission,
  requestNotificationPermission,
  type PermissionState,
} from '../lib/notifications';
import { MoonIcon, SunIcon } from './icons';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider opacity-60">{title}</h3>
      {children}
    </section>
  );
}

/** Bryter med synlig tittel og beskrivelse – hele raden er klikkbar. */
function ToggleRow({
  id,
  checked,
  onChange,
  label,
  description,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description: string;
}) {
  const descId = `${id}-beskrivelse`;
  return (
    <div
      className="flex cursor-pointer items-start justify-between gap-3"
      onClick={() => onChange(!checked)}
    >
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        <span id={descId} className="text-xs opacity-60">
          {description}
        </span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} describedBy={descId} />
    </div>
  );
}

function NumberField({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-1 flex-col gap-1">
      <span className="text-xs opacity-70">{label}</span>
      <span className="relative">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            if (!Number.isFinite(parsed)) return;
            onChange(Math.min(max, Math.max(min, parsed)));
          }}
          className="w-full rounded-xl bg-white/45 px-3 py-2 pr-11 text-sm tabular-nums outline-none dark:bg-slate-950/35"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs opacity-50">
          {unit}
        </span>
      </span>
    </label>
  );
}

export function SettingsModal() {
  const modal = useUiStore((s) => s.modal);
  const openModal = useUiStore((s) => s.openModal);
  const closeModal = useUiStore((s) => s.closeModal);
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const resetSettings = useSettingsStore((s) => s.reset);
  const syncIdle = useTimerStore((s) => s.syncIdle);

  const [permission, setPermission] = useState<PermissionState>(() => notificationPermission());

  const open = modal === 'settings';

  const patch = (patchValues: Parameters<typeof update>[0]): void => {
    update(patchValues);
    syncIdle();
  };

  return (
    <Modal open={open} title="Innstillinger" onClose={closeModal}>
      <div className="flex flex-col gap-6">
        <Section title="Varigheter">
          <div className="flex flex-wrap gap-3">
            <NumberField
              label="Fokus"
              unit="min"
              value={settings.focusMinutes}
              min={MIN_MINUTES}
              max={MAX_MINUTES}
              onChange={(value) => patch({ focusMinutes: value })}
            />
            <NumberField
              label="Kort pause"
              unit="min"
              value={settings.shortBreakMinutes}
              min={MIN_MINUTES}
              max={MAX_MINUTES}
              onChange={(value) => patch({ shortBreakMinutes: value })}
            />
            <NumberField
              label="Lang pause"
              unit="min"
              value={settings.longBreakMinutes}
              min={MIN_MINUTES}
              max={MAX_MINUTES}
              onChange={(value) => patch({ longBreakMinutes: value })}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <NumberField
              label="Fokusøkter før lang pause"
              unit="stk"
              value={settings.sessionsBeforeLongBreak}
              min={MIN_SESSIONS_BEFORE_LONG}
              max={MAX_SESSIONS_BEFORE_LONG}
              onChange={(value) => patch({ sessionsBeforeLongBreak: value })}
            />
            <NumberField
              label="Daglig mål"
              unit="timer"
              value={settings.dailyGoalHours}
              min={0}
              max={24}
              onChange={(value) => patch({ dailyGoalHours: value })}
            />
          </div>
          <p className="text-xs opacity-60">
            Daglig mål kan settes til 0 for å skjule fremdriftsmåleren.
          </p>
        </Section>

        <Section title="Automatikk">
          <div className="flex flex-col gap-3">
            <ToggleRow
              id="auto-start-breaks"
              checked={settings.autoStartBreaks}
              onChange={(checked) => patch({ autoStartBreaks: checked })}
              label="Start pauser automatisk"
              description="Pausten starter av seg selv når en fokusøkt er ferdig – du slipper å trykke."
            />
            <ToggleRow
              id="auto-start-focus"
              checked={settings.autoStartFocus}
              onChange={(checked) => patch({ autoStartFocus: checked })}
              label="Start neste fokusøkt automatisk"
              description="Neste fokusøkt begynner med en gang pausen er over. Slå av for å styre tempoet selv."
            />
            <ToggleRow
              id="notifications"
              checked={settings.notificationsEnabled}
              onChange={(checked) => {
                patch({ notificationsEnabled: checked });
                if (checked) void requestNotificationPermission().then(setPermission);
              }}
              label="Vis nettleservarsel når økten er ferdig"
              description="Gir et varsel fra nettleseren – også når fanen ligger i bakgrunnen. Kan kreve tillatelse."
            />
            {settings.notificationsEnabled && permission !== 'granted' && permission !== 'unsupported' && (
              <button
                type="button"
                onClick={async () => setPermission(await requestNotificationPermission())}
                className="self-start rounded-lg bg-white/40 px-3 py-1.5 text-xs font-medium transition hover:bg-white/60 dark:bg-slate-950/35 dark:hover:bg-slate-950/55"
              >
                Gi varsel-tillatelse
              </button>
            )}
            {permission === 'denied' && (
              <p className="text-xs text-amber-300">
                Varsler er blokkert i nettleseren – endre dette i nettleserens innstillinger.
              </p>
            )}
            {permission === 'unsupported' && (
              <p className="text-xs opacity-60">Denne nettleseren støtter ikke varsler.</p>
            )}
          </div>
        </Section>

        <Section title="Utseende">
          <div className="flex items-center gap-2">
            {(['light', 'dark'] as const).map((theme) => (
              <button
                key={theme}
                type="button"
                aria-pressed={settings.theme === theme}
                onClick={() => update({ theme })}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                  settings.theme === theme
                    ? 'bg-indigo-500 text-white'
                    : 'bg-white/25 hover:bg-white/40 dark:bg-slate-950/30 dark:hover:bg-slate-950/50'
                }`}
              >
                {theme === 'light' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
                {theme === 'light' ? 'Lys' : 'Mørk'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openModal('backgrounds')}
              className="rounded-xl bg-white/25 px-4 py-2 text-sm font-medium transition hover:bg-white/40 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
            >
              Bytt bakgrunn …
            </button>
          </div>
        </Section>

        <Section title="Data">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openModal('sounds')}
              className="rounded-xl bg-white/25 px-4 py-2 text-sm font-medium transition hover:bg-white/40 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
            >
              Åpne lydmikser …
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Tilbakestill alle innstillinger til standard?')) {
                  resetSettings();
                  syncIdle();
                }
              }}
              className="rounded-xl bg-white/25 px-4 py-2 text-sm font-medium transition hover:bg-rose-500/25 dark:bg-slate-950/30 dark:hover:bg-rose-500/25"
            >
              Tilbakestill innstillinger
            </button>
          </div>
          <p className="text-xs opacity-60">
            Historikk og oppgaver kan administreres under Statistikk. Alt lagres lokalt i
            nettleseren din.
          </p>
        </Section>
      </div>
    </Modal>
  );
}
