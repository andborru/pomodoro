import { useState } from 'react';
import { addDays, addWeeks, format, startOfWeek } from 'date-fns';
import { nb } from 'date-fns/locale';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { weekRange } from '../lib/stats';
import { formatSeconds } from '../lib/time';
import type { LeaderboardEntryDto } from '../../shared/schemas.js';

/** Plass-badge: gull/sølv/bronse til de tre øverste. */
function rankBadge(rank: number): string {
  if (rank === 1) return 'bg-amber-400 text-slate-900';
  if (rank === 2) return 'bg-slate-300 text-slate-900';
  if (rank === 3) return 'bg-orange-400 text-slate-900';
  return 'bg-white/40 text-slate-700 dark:bg-slate-950/40 dark:text-slate-200';
}

function øktLabel(count: number): string {
  return count === 1 ? '1 økt' : `${count} økter`;
}

/** Én rad i topp-listen. */
function LeaderboardRow({
  entry,
  isMe,
}: {
  entry: Pick<LeaderboardEntryDto, 'rank' | 'name' | 'totalSeconds' | 'sessionCount'>;
  isMe: boolean;
}) {
  return (
    <li
      className={`flex items-center gap-3 rounded-xl px-2 py-2 sm:px-3 ${
        isMe ? 'bg-indigo-500/15' : ''
      }`}
    >
      <span
        aria-label={`Plass ${entry.rank}`}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${rankBadge(entry.rank)}`}
      >
        {entry.rank}
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">
        {entry.name}
        {isMe && (
          <span className="ml-1.5 rounded-full bg-indigo-500 px-1.5 py-0.5 align-middle text-[10px] font-semibold text-white">
            Deg
          </span>
        )}
      </span>
      <span className="hidden shrink-0 text-xs opacity-60 sm:block">{øktLabel(entry.sessionCount)}</span>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {formatSeconds(entry.totalSeconds)}
      </span>
    </li>
  );
}

/** Global topp-liste: mest fokustid i valgt uke, på tvers av alle brukere. */
export function LeaderboardCard() {
  const [weekOffset, setWeekOffset] = useState(0);
  const meId = useAuthStore((s) => s.user?.id);

  const { from, to } = weekRange(new Date(), weekOffset);
  const { data, isPending, isError } = useQuery({
    queryKey: ['stats', 'leaderboard', from],
    queryFn: () => api.getStatsLeaderboard(from, to),
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });

  const entries = data?.entries ?? [];
  const me = data?.me ?? null;
  const meInTop = entries.some((entry) => entry.userId === meId);

  const mandag = startOfWeek(addWeeks(new Date(), weekOffset), { weekStartsOn: 1 });
  const søndag = addDays(mandag, 6);
  const ukenr = format(mandag, 'w', { locale: nb });
  const ukeLabel = `${format(mandag, 'd. MMM', { locale: nb })} – ${format(søndag, 'd. MMM', { locale: nb })}`;

  return (
    <section className="glass rounded-3xl p-5 sm:p-6" aria-label="Ukens topp-liste">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Ukens topp-liste</h2>
          <p className="text-xs opacity-60">
            Uke {ukenr} · {ukeLabel} · alle brukere
          </p>
        </div>
        <div className="flex items-center gap-1 text-sm">
          <button
            type="button"
            onClick={() => setWeekOffset((value) => value - 1)}
            aria-label="Forrige uke"
            className="rounded-full bg-white/25 px-2.5 py-1 font-semibold transition hover:bg-white/40 dark:bg-slate-950/25 dark:hover:bg-slate-950/40"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((value) => Math.min(0, value + 1))}
            disabled={weekOffset === 0}
            aria-label="Neste uke"
            className="rounded-full bg-white/25 px-2.5 py-1 font-semibold transition hover:bg-white/40 disabled:opacity-40 dark:bg-slate-950/25 dark:hover:bg-slate-950/40"
          >
            ›
          </button>
        </div>
      </div>

      {isPending ? (
        <p className="py-6 text-center text-sm opacity-60">Laster topp-listen …</p>
      ) : isError ? (
        <p className="py-6 text-center text-sm opacity-60">Kunne ikke hente topp-listen.</p>
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-sm opacity-60">Ingen fokusøkter i denne uken ennå.</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {entries.map((entry) => (
            <LeaderboardRow key={entry.userId} entry={entry} isMe={entry.userId === meId} />
          ))}
          {me != null && !meInTop && (
            <>
              <li aria-hidden="true" className="py-1 text-center opacity-40">
                ⋯
              </li>
              <LeaderboardRow
                entry={{ rank: me.rank, name: 'Deg', totalSeconds: me.totalSeconds, sessionCount: me.sessionCount }}
                isMe
              />
            </>
          )}
        </ol>
      )}
    </section>
  );
}
