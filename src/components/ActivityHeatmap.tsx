import { useMemo } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import { nb } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSettingsStore } from '../store/useSettingsStore';
import { dateKey, heatLevel } from '../lib/stats';
import { formatSeconds } from '../lib/time';

const WEEKS = 20;

const LEVEL_CLASSES = [
  'bg-slate-400/20 dark:bg-white/10',
  'bg-indigo-200 dark:bg-indigo-900',
  'bg-indigo-300 dark:bg-indigo-700',
  'bg-indigo-400 dark:bg-indigo-500',
  'bg-indigo-600 dark:bg-indigo-300',
] as const;

/** Kalender-heatmap à la GitHub: timer per dag de siste 20 ukene. */
export function ActivityHeatmap() {
  const goalHours = useSettingsStore((s) => s.settings.dailyGoalHours);

  const { weeks, from, to } = useMemo(() => {
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const firstWeek = startOfWeek(addDays(startOfToday, -7 * (WEEKS - 1)), { weekStartsOn: 1 });
    const weekColumns: (Date | null)[][] = [];
    for (let w = 0; w < WEEKS; w++) {
      const days: (Date | null)[] = [];
      for (let d = 0; d < 7; d++) {
        const day = addDays(firstWeek, w * 7 + d);
        days.push(day <= startOfToday ? day : null);
      }
      weekColumns.push(days);
    }
    return { weeks: weekColumns, from: dateKey(firstWeek), to: dateKey(startOfToday) };
  }, []);

  // Dag-totaler for hele perioden, ferdig aggregert i databasen.
  const { data } = useQuery({
    queryKey: ['stats', 'daily', 'heatmap', from, to],
    queryFn: () => api.getStatsDaily(from, to),
  });

  const byDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of data?.days ?? []) map.set(row.date, row.totalSeconds);
    return map;
  }, [data]);

  return (
    <section className="glass rounded-3xl p-5 sm:p-6" aria-label="Aktivitetskalender">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Aktivitet siste {WEEKS} uker</h2>
        <div className="flex items-center gap-1.5 text-[11px] opacity-70" aria-label="Fargeforklaring">
          <span>Mindre</span>
          {LEVEL_CLASSES.map((cls, i) => (
            <span key={i} className={`h-3 w-3 rounded-[3px] ${cls}`} aria-hidden="true" />
          ))}
          <span>Mer</span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex gap-1.5" role="img" aria-label="Kalender med fokusminutter per dag">
          <div className="flex shrink-0 flex-col gap-[3px] pt-4 text-[10px] opacity-60" aria-hidden="true">
            {['ma', '', 'on', '', 'fr', '', 'sø'].map((label, i) => (
              <span key={i} className="h-3.5 leading-[14px]">
                {label}
              </span>
            ))}
          </div>
          {weeks.map((week, weekIndex) => {
            const firstDay = week.find((d): d is Date => d != null);
            const previousFirstDay = weeks[weekIndex - 1]?.find((d): d is Date => d != null);
            const monthLabel =
              firstDay != null && (previousFirstDay == null || firstDay.getMonth() !== previousFirstDay.getMonth())
                ? format(firstDay, 'LLL', { locale: nb })
                : '';
            return (
              <div key={weekIndex} className="flex w-3.5 shrink-0 flex-col gap-[3px]">
                <span className="h-3.5 whitespace-nowrap text-[10px] leading-[14px] opacity-60">
                  {monthLabel}
                </span>
                {week.map((day, dayIndex) => {
                  if (day == null) {
                    return <span key={dayIndex} className="h-3.5 w-3.5" />;
                  }
                  const seconds = byDate.get(dateKey(day)) ?? 0;
                  const level = heatLevel(seconds / 3600, goalHours);
                  return (
                    <span
                      key={dayIndex}
                      title={`${format(day, 'd. MMM', { locale: nb })} – ${formatSeconds(seconds)}`}
                      className={`h-3.5 w-3.5 rounded-[3px] ${LEVEL_CLASSES[level]}`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
