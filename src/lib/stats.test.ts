import { describe, expect, it } from 'vitest';
import {
  averageActiveDaySeconds,
  bestDay,
  currentStreak,
  dateKey,
  heatLevel,
  lastNDaysSeries,
  secondsByDate,
  secondsInRange,
  secondsThisMonth,
  secondsThisWeek,
  secondsToday,
  totalSeconds,
  weekRange,
} from './stats';
import type { FocusSession } from '../types';

/** Onsdag 2. desember 2026, 15:00 lokal tid. */
const NOW = new Date(2026, 11, 2, 15, 0, 0);

describe('weekRange', () => {
  it('gir mandag–søndag for inneværende uke', () => {
    expect(weekRange(NOW, 0)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });

  it('håndterer søndag som sist dag (samme uke som mandagen seks dager før)', () => {
    const søndag = new Date(2026, 11, 6, 23, 0, 0);
    expect(weekRange(søndag, 0)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
  });

  it('kan gå tilbake til forrige uke', () => {
    expect(weekRange(NOW, -1)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
  });

  it('kan gå flere uker tilbake', () => {
    expect(weekRange(NOW, -3)).toEqual({ from: '2026-11-09', to: '2026-11-15' });
  });
});

function makeSession(date: string, durationSeconds: number, taskId?: string): FocusSession {
  const startedAt = new Date(`${date}T12:00:00`).getTime();
  return {
    id: `${date}-${durationSeconds}`,
    date,
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    taskId,
    type: 'focus',
  };
}

describe('secondsByDate', () => {
  it('summerer økter per dato', () => {
    const sessions = [makeSession('2026-12-01', 1500), makeSession('2026-12-01', 900), makeSession('2026-12-02', 600)];
    const byDate = secondsByDate(sessions);
    expect(byDate.get('2026-12-01')).toBe(2400);
    expect(byDate.get('2026-12-02')).toBe(600);
    expect(byDate.size).toBe(2);
  });

  it('bruker starttid som nøkkel når date-feltet mangler', () => {
    const session = { ...makeSession('2026-12-01', 600), date: '' };
    expect(secondsByDate([session]).get(dateKey(session.startedAt))).toBe(600);
  });
});

describe('totalSeconds / secondsInRange', () => {
  it('summerer alle økter', () => {
    expect(totalSeconds([makeSession('2026-12-01', 600), makeSession('2026-12-02', 300)])).toBe(900);
  });

  it('holder kun økter innenfor intervallet (inklusive ender)', () => {
    const sessions = [
      makeSession('2026-11-29', 100),
      makeSession('2026-11-30', 200),
      makeSession('2026-12-01', 300),
      makeSession('2026-12-02', 400),
      makeSession('2026-12-03', 500),
    ];
    const sum = secondsInRange(sessions, new Date(2026, 10, 30), new Date(2026, 11, 2));
    expect(sum).toBe(200 + 300 + 400);
  });
});

describe('secondsToday / ThisWeek / ThisMonth', () => {
  const sessions = [
    makeSession('2026-11-29', 100), // søndag forrige uke
    makeSession('2026-11-30', 200), // mandag denne uken
    makeSession('2026-12-01', 300),
    makeSession('2026-12-02', 400), // i dag
  ];

  it('summerer kun i dag', () => {
    expect(secondsToday(sessions, NOW)).toBe(400);
  });

  it('summerer fra mandag (norsk ukestart)', () => {
    expect(secondsThisWeek(sessions, NOW)).toBe(200 + 300 + 400);
  });

  it('summerer fra 1. i måneden', () => {
    expect(secondsThisMonth(sessions, NOW)).toBe(300 + 400);
  });

  it('returnerer 0 for tom historikk', () => {
    expect(secondsToday([], NOW)).toBe(0);
    expect(secondsThisWeek([], NOW)).toBe(0);
    expect(secondsThisMonth([], NOW)).toBe(0);
  });
});

describe('lastNDaysSeries', () => {
  it('lager én post per dag, eldst først, avsluttet med i dag', () => {
    const series = lastNDaysSeries([makeSession('2026-12-02', 1800)], 7, NOW);
    expect(series).toHaveLength(7);
    expect(series[0].date).toBe('2026-11-26');
    expect(series[6].date).toBe('2026-12-02');
  });

  it('fordeler sekunder på riktig dag og regner om til timer', () => {
    const series = lastNDaysSeries([makeSession('2026-12-01', 3600)], 7, NOW);
    expect(series[5].seconds).toBe(3600);
    expect(series[5].hours).toBe(1);
    expect(series[6].seconds).toBe(0);
  });

  it('håndterer flere økter samme dag', () => {
    const series = lastNDaysSeries(
      [makeSession('2026-12-02', 900), makeSession('2026-12-02', 900)],
      7,
      NOW,
    );
    expect(series[6].seconds).toBe(1800);
  });
});

describe('currentStreak', () => {
  it('teller dager på rad med minst én økt', () => {
    const sessions = [
      makeSession('2026-11-30', 600),
      makeSession('2026-12-01', 600),
      makeSession('2026-12-02', 600),
    ];
    expect(currentStreak(sessions, NOW)).toBe(3);
  });

  it('lar streaken overleve en dag der i dag ikke er logget ennå', () => {
    const sessions = [makeSession('2026-11-30', 600), makeSession('2026-12-01', 600)];
    expect(currentStreak(sessions, NOW)).toBe(2);
  });

  it('bryter streaken ved en hull-dag', () => {
    const sessions = [makeSession('2026-12-02', 600), makeSession('2026-11-30', 600)];
    expect(currentStreak(sessions, NOW)).toBe(1);
  });

  it('returnerer 0 uten økter', () => {
    expect(currentStreak([], NOW)).toBe(0);
  });
});

describe('bestDay', () => {
  it('finner dagen med mest fokustid', () => {
    const sessions = [makeSession('2026-12-01', 600), makeSession('2026-12-02', 2400)];
    expect(bestDay(sessions)).toEqual({ date: '2026-12-02', seconds: 2400 });
  });

  it('returnerer null for tom historikk', () => {
    expect(bestDay([])).toBeNull();
  });
});

describe('averageActiveDaySeconds', () => {
  it('deler totaltid på antall aktive dager i vinduet', () => {
    const sessions = [makeSession('2026-12-01', 1800), makeSession('2026-12-02', 1800)];
    // Vindu på 30 dager, men kun 2 aktive dager.
    expect(averageActiveDaySeconds(sessions, 30, NOW)).toBe(1800);
  });

  it('ignorerer økter utenfor vinduet', () => {
    const sessions = [makeSession('2026-11-01', 3600), makeSession('2026-12-02', 1800)];
    expect(averageActiveDaySeconds(sessions, 30, NOW)).toBe(1800);
  });

  it('returnerer 0 uten økter', () => {
    expect(averageActiveDaySeconds([], 30, NOW)).toBe(0);
  });
});

describe('heatLevel', () => {
  it('mapper timer mot dagens mål til nivå 0–4', () => {
    expect(heatLevel(0, 4)).toBe(0);
    expect(heatLevel(0.5, 4)).toBe(1);
    expect(heatLevel(2, 4)).toBe(2);
    expect(heatLevel(4, 4)).toBe(4);
    expect(heatLevel(8, 4)).toBe(4); // taktes
  });

  it('bruker standardmål på 4 timer når mål er 0', () => {
    expect(heatLevel(2, 0)).toBe(2);
  });
});
