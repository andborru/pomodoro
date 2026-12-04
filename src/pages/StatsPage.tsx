import { StatCards } from '../components/StatCards';
import { BarChartCard } from '../components/BarChartCard';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { LeaderboardCard } from '../components/LeaderboardCard';
import { SessionHistory } from '../components/SessionHistory';

export function StatsPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pb-10 pt-2 sm:px-6">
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
