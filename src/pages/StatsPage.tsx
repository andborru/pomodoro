import { StatCards } from '../components/StatCards';
import { BarChartCard } from '../components/BarChartCard';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { LeaderboardCard } from '../components/LeaderboardCard';
import { SessionHistory } from '../components/SessionHistory';
import { ArrowLeftIcon } from '../components/icons';
import { useUiStore } from '../store/useUiStore';

export function StatsPage() {
  const setPage = useUiStore((s) => s.setPage);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-10 pt-2 sm:px-6">
      <button
        type="button"
        onClick={() => setPage('main')}
        className="glass flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition hover:bg-white/40 dark:hover:bg-white/10"
        aria-label="Tilbake til hovedsiden"
      >
        <ArrowLeftIcon size={16} />
        Tilbake
      </button>
      <StatCards />
      <div className="grid gap-4 lg:grid-cols-2">
        <BarChartCard />
        <ActivityHeatmap />
      </div>
      <LeaderboardCard />
      <SessionHistory />
    </div>
  );
}
