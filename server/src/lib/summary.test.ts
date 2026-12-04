import { describe, expect, it } from 'vitest';
import { computeSummary } from './summary.js';
import { addDaysToDateString } from './local-date.js';

const TODAY = '2026-12-04'; // fredag

describe('computeSummary', () => {
  it('summerer i dag, uke og måned – og finner beste dag', () => {
    const days = [
      { date: '2026-11-29', seconds: 3600 }, // søndag – forrige uke
      { date: '2026-11-30', seconds: 1800 }, // mandag – denne uken
      { date: '2026-12-01', seconds: 900 },
      { date: '2026-12-04', seconds: 1500 }, // i dag
    ];
    const s = computeSummary({ days, today: TODAY });
    expect(s.todaySeconds).toBe(1500);
    expect(s.weekSeconds).toBe(1800 + 900 + 1500);
    expect(s.monthSeconds).toBe(900 + 1500);
    expect(s.bestDay).toEqual({ date: '2026-11-29', seconds: 3600 });
    expect(s.streakDays).toBe(1);
  });

  it('holder streaken i live når i dag ikke er logget ennå', () => {
    const days = [
      { date: '2026-12-02', seconds: 600 },
      { date: '2026-12-03', seconds: 600 },
    ];
    const s = computeSummary({ days, today: TODAY });
    expect(s.streakDays).toBe(2);
    expect(s.todaySeconds).toBe(0);
  });

  it('bryter streaken ved hull i dagene', () => {
    const days = [
      { date: '2026-12-01', seconds: 600 },
      { date: '2026-12-03', seconds: 600 },
    ];
    const s = computeSummary({ days, today: TODAY });
    expect(s.streakDays).toBe(1);
  });

  it('snittet dekker kun aktive dager innenfor de siste 30 dagene', () => {
    const days = [
      { date: addDaysToDateString(TODAY, -10), seconds: 900 },
      { date: addDaysToDateString(TODAY, -40), seconds: 900 }, // utenfor vinduet
      { date: TODAY, seconds: 300 },
    ];
    const s = computeSummary({ days, today: TODAY });
    expect(s.averageActiveDaySeconds).toBe(600);
  });

  it('håndterer tom historikk', () => {
    const s = computeSummary({ days: [], today: TODAY });
    expect(s).toEqual({
      todaySeconds: 0,
      weekSeconds: 0,
      monthSeconds: 0,
      streakDays: 0,
      averageActiveDaySeconds: 0,
      bestDay: null,
    });
  });
});
