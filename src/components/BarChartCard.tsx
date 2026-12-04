import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { subDays } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSettingsStore } from '../store/useSettingsStore';
import { dailyRowsToSeries, dateKey } from '../lib/stats';
import { formatHours } from '../lib/time';

/** Stolpediagram over timer per dag, med faner for 7/30 dager. */
export function BarChartCard() {
  const [range, setRange] = useState<7 | 30>(7);
  const goalHours = useSettingsStore((s) => s.settings.dailyGoalHours);

  // Dag-totaler hentes ferdig aggregert fra serveren.
  const { data } = useQuery({
    queryKey: ['stats', 'daily', 'bar', range],
    queryFn: () =>
      api.getStatsDaily(dateKey(subDays(new Date(), range - 1)), dateKey(new Date())),
    placeholderData: (previous) => previous,
  });

  const series = useMemo(() => dailyRowsToSeries(data?.days ?? [], range), [data, range]);

  return (
    <section className="glass rounded-3xl p-5 sm:p-6" aria-label="Timer per dag">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Timer per dag</h2>
        <div className="flex items-center gap-1 rounded-full bg-white/25 p-1 text-sm dark:bg-slate-950/25">
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={range === days}
              onClick={() => setRange(days)}
              className={`rounded-full px-3 py-1 font-medium transition ${
                range === days
                  ? 'bg-white/70 text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                  : 'hover:bg-white/30 dark:hover:bg-white/5'
              }`}
            >
              {days} dager
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full" role="img" aria-label={`Stolpediagram over timer per dag de siste ${range} dagene`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.12} vertical={false} />
            <XAxis
              dataKey={range === 7 ? 'dayLabel' : 'date'}
              tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.65 }}
              tickLine={false}
              axisLine={false}
              interval={range === 7 ? 0 : 'preserveStartEnd'}
              tickFormatter={(value: string) => (range === 30 ? value.slice(5) : value)}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'currentColor', opacity: 0.65 }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(value: number) => `${value} t`}
            />
            <Tooltip
              cursor={{ fill: 'currentColor', opacity: 0.08 }}
              formatter={(value) => formatHours(Number(value))}
              labelFormatter={(label) => String(label)}
            />
            <Bar dataKey="hours" fill="#818cf8" radius={[5, 5, 0, 0]} maxBarSize={26} />
            {goalHours > 0 && (
              <ReferenceLine
                y={goalHours}
                stroke="#34d399"
                strokeDasharray="6 4"
                label={{ value: `${String(goalHours).replace('.', ',')} t mål`, position: 'insideTopRight', fontSize: 11, fill: '#34d399' }}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
