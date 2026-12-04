import { type ReactNode } from 'react';
import { format } from 'date-fns';
import { nb } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import type { StatsSummaryDto } from '../../shared/schemas.js';
import { api } from '../lib/api';
import { useSettingsStore } from '../store/useSettingsStore';
import { formatSeconds } from '../lib/time';
import { FlameIcon, TargetIcon } from './icons';

const EMPTY_SUMMARY: StatsSummaryDto = {
  todaySeconds: 0,
  weekSeconds: 0,
  monthSeconds: 0,
  streakDays: 0,
  averageActiveDaySeconds: 0,
  bestDay: null,
};

function Card({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="glass-sm flex flex-col gap-1 rounded-2xl p-4">
      <p className="text-xs font-semibold uppercase tracking-wider opacity-60">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-xs opacity-60">{sub}</p>}
      {children}
    </div>
  );
}

export function StatCards() {
  // Aggregeres i databasen – klienten slipper å laste alle øktene.
  const { data, isLoading } = useQuery({
    queryKey: ['stats', 'summary'],
    queryFn: () => api.getStatsSummary(),
  });
  const goalHours = useSettingsStore((s) => s.settings.dailyGoalHours);

  const stats = data ?? EMPTY_SUMMARY;
  const loading = isLoading && data == null;

  const goalFraction = goalHours > 0 ? Math.min(1, stats.todaySeconds / 3600 / goalHours) : 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" aria-label="Oppsummering">
      <Card label="I dag" value={loading ? '…' : formatSeconds(stats.todaySeconds)}>
        {goalHours > 0 && (
          <div className="mt-1">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-slate-400/25 dark:bg-white/15"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={Math.round(goalHours * 60)}
              aria-valuenow={Math.round((stats.todaySeconds / 3600) * 60)}
              aria-label={`Fremdrift mot daglig mål på ${goalHours} timer`}
            >
              <div
                className="h-full rounded-full bg-indigo-400 transition-all"
                style={{ width: `${goalFraction * 100}%` }}
              />
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs opacity-70">
              <TargetIcon size={13} />
              {(stats.todaySeconds / 3600).toFixed(1).replace('.', ',')} / {String(goalHours).replace('.', ',')} t mot mål
            </p>
          </div>
        )}
      </Card>
      <Card label="Denne uken" value={loading ? '…' : formatSeconds(stats.weekSeconds)} sub="mandag til i dag" />
      <Card label="Denne måneden" value={loading ? '…' : formatSeconds(stats.monthSeconds)} />
      <Card
        label="Streak"
        value={`${stats.streakDays} ${stats.streakDays === 1 ? 'dag' : 'dager'}`}
        sub="på rad med fokus"
      >
        <p className="flex items-center gap-1 text-xs opacity-70">
          <FlameIcon size={13} />
          {stats.streakDays > 0 ? 'Imponerende!' : 'Start i dag!'}
        </p>
      </Card>
      <Card
        label="Snitt per dag"
        value={loading ? '…' : formatSeconds(stats.averageActiveDaySeconds)}
        sub="siste 30 dager (aktive dager)"
      />
      <Card
        label="Beste dag"
        value={stats.bestDay != null ? formatSeconds(stats.bestDay.seconds) : '–'}
        sub={
          stats.bestDay != null
            ? format(new Date(`${stats.bestDay.date}T12:00:00`), 'd. MMM yyyy', { locale: nb })
            : 'ingen data ennå'
        }
      />
    </div>
  );
}
