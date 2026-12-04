import { MODE_LABELS, useTimerStore } from '../store/useTimerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTasksStore } from '../store/useTasksStore';
import { formatClock } from '../lib/time';
import type { TimerMode } from '../types';
import { PauseIcon, PlayIcon, PlusIcon, ResetIcon, SkipIcon, MinusIcon } from './icons';

const MODE_ORDER: TimerMode[] = ['focus', 'shortBreak', 'longBreak'];

const RING_COLORS: Record<TimerMode, string> = {
  focus: '#818cf8',
  shortBreak: '#34d399',
  longBreak: '#60a5fa',
};

function ModeTabs() {
  const mode = useTimerStore((s) => s.mode);
  const running = useTimerStore((s) => s.status === 'running');
  const setMode = useTimerStore((s) => s.setMode);

  return (
    <div
      role="group"
      aria-label="Timer-modus"
      className="flex items-center gap-1 rounded-full bg-white/25 p-1 dark:bg-slate-950/25"
    >
      {MODE_ORDER.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          disabled={running}
          onClick={() => setMode(m)}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            mode === m
              ? 'bg-white/70 text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
              : 'text-slate-700 hover:bg-white/30 dark:text-slate-200 dark:hover:bg-white/5'
          } ${running && mode !== m ? 'cursor-not-allowed opacity-50' : ''}`}
        >
          {MODE_LABELS[m]}
        </button>
      ))}
    </div>
  );
}

function ProgressRing() {
  const mode = useTimerStore((s) => s.mode);
  const status = useTimerStore((s) => s.status);
  const remainingMs = useTimerStore((s) => s.remainingMs);
  const plannedMs = useTimerStore((s) => s.plannedMs);

  const size = 288;
  const radius = 128;
  const circumference = 2 * Math.PI * radius;
  const fraction = plannedMs > 0 ? Math.max(0, Math.min(1, remainingMs / plannedMs)) : 0;
  const offset = circumference * fraction;

  return (
    <div className="relative flex items-center justify-center" role="timer" aria-live="off">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={11}
          strokeLinecap="round"
          className="opacity-15"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={RING_COLORS[mode]}
          strokeWidth={11}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: status === 'running' ? 'stroke-dashoffset 0.3s linear' : undefined }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-6xl font-semibold tabular-nums tracking-tight sm:text-7xl">
          {formatClock(remainingMs)}
        </span>
        <span className="mt-2 text-sm font-medium uppercase tracking-widest opacity-70">
          {MODE_LABELS[mode]}
        </span>
      </div>
    </div>
  );
}

function SessionDots() {
  const completed = useTimerStore((s) => s.completedFocusSessions);
  const beforeLong = useSettingsStore((s) => s.settings.sessionsBeforeLongBreak);
  const filled =
    completed > 0 && completed % beforeLong === 0 ? beforeLong : completed % beforeLong;

  return (
    <div className="flex items-center gap-2" aria-label={`${completed} fullførte fokusøkter`}>
      {Array.from({ length: beforeLong }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full transition ${
            i < filled ? 'bg-indigo-400' : 'bg-current opacity-25'
          }`}
        />
      ))}
    </div>
  );
}

function Controls() {
  const status = useTimerStore((s) => s.status);
  const start = useTimerStore((s) => s.start);
  const pause = useTimerStore((s) => s.pause);
  const reset = useTimerStore((s) => s.reset);
  const skip = useTimerStore((s) => s.skip);
  const adjustMinutes = useTimerStore((s) => s.adjustMinutes);

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button
        type="button"
        onClick={reset}
        aria-label="Nullstill økten"
        title="Nullstill (R)"
        className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/20 transition hover:bg-white/30 dark:bg-white/10 dark:hover:bg-white/15"
      >
        <ResetIcon size={22} />
      </button>

      <button
        type="button"
        onClick={status === 'running' ? pause : start}
        className="inline-flex h-16 min-w-40 items-center justify-center gap-2 rounded-full bg-indigo-500 px-8 text-lg font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-400 active:scale-95"
      >
        {status === 'running' ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
        {status === 'running' ? 'Pause' : status === 'paused' ? 'Fortsett' : 'Start'}
      </button>

      <button
        type="button"
        onClick={skip}
        aria-label="Hopp over økten"
        title="Hopp over (S)"
        className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/20 transition hover:bg-white/30 dark:bg-white/10 dark:hover:bg-white/15"
      >
        <SkipIcon size={22} />
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => adjustMinutes(-5)}
          disabled={status === 'idle'}
          aria-label="Minsk gjenstående tid med 5 minutter"
          title="−5 min"
          className="inline-flex h-9 items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-medium transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5 dark:hover:bg-white/10"
        >
          <MinusIcon size={14} />
          5 min
        </button>
        <button
          type="button"
          onClick={() => adjustMinutes(5)}
          disabled={status === 'idle'}
          aria-label="Øk gjenstående tid med 5 minutter"
          title="+5 min"
          className="inline-flex h-9 items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-medium transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/5 dark:hover:bg-white/10"
        >
          <PlusIcon size={14} />
          5 min
        </button>
      </div>
    </div>
  );
}

function ActiveTaskChip() {
  const activeTaskId = useTasksStore((s) => s.activeTaskId);
  const tasks = useTasksStore((s) => s.tasks);
  const setActive = useTasksStore((s) => s.setActive);
  const task = tasks.find((t) => t.id === activeTaskId);

  if (task == null) {
    return (
      <p className="text-sm opacity-70">
        Velg en oppgave i listen for å knytte fokustiden til den.
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setActive(null)}
      className="inline-flex max-w-full items-center gap-2 rounded-full bg-indigo-500/15 px-3 py-1.5 text-sm transition hover:bg-indigo-500/25"
      title="Klikk for å fjerne kobling"
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-400" aria-hidden="true" />
      <span className="truncate">{task.title}</span>
    </button>
  );
}

export function Timer() {
  return (
    <section className="glass flex flex-col items-center gap-6 rounded-[2rem] px-6 py-8 sm:px-10 sm:py-10">
      <ModeTabs />
      <ProgressRing />
      <SessionDots />
      <Controls />
      <ActiveTaskChip />
    </section>
  );
}
