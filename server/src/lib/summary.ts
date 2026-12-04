/** Ren summering over dag-totaler – enkel å enhetsteste. */

import {
  addDaysToDateString,
  firstOfMonthDateString,
  mondayOfDateString,
} from './local-date.js';
import type { StatsSummaryDto } from '../../../shared/schemas.js';

export interface DayTotal {
  date: string;
  seconds: number;
}

export interface SummaryInput {
  /** Dag-totaler (bare dager med data trengs), eldst først eller sist – likegyldig. */
  days: DayTotal[];
  /** Dagens dato-nøkkel i brukerens tidssone (yyyy-MM-dd). */
  today: string;
}

/**
 * Beregner sammendraget fra dag-totaler:
 * - i dag / denne uken (mandag–) / denne måneden
 * - streak: dager på rad med ≥ 1 økt, ending i dag (eller i går hvis i dag
 *   ikke er logget ennå – streaken lever)
 * - gjennomsnitt per aktiv dag de siste 30 dagene
 * - beste dag totalt
 */
export function computeSummary({ days, today }: SummaryInput): StatsSummaryDto {
  const byDate = new Map<string, number>();
  for (const day of days) {
    byDate.set(day.date, (byDate.get(day.date) ?? 0) + day.seconds);
  }

  const weekStart = mondayOfDateString(today);
  const monthStart = firstOfMonthDateString(today);

  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let best: { date: string; seconds: number } | null = null;

  for (const [date, seconds] of byDate) {
    if (date === today) todaySeconds += seconds;
    if (date >= weekStart && date <= today) weekSeconds += seconds;
    if (date >= monthStart && date <= today) monthSeconds += seconds;
    if (seconds > 0 && (best == null || seconds > best.seconds)) {
      best = { date, seconds };
    }
  }

  // Streak: tell bakover fra i dag (med nådestiltand for i dag).
  let streakDate = today;
  if ((byDate.get(streakDate) ?? 0) <= 0) streakDate = addDaysToDateString(streakDate, -1);
  let streakDays = 0;
  while ((byDate.get(streakDate) ?? 0) > 0) {
    streakDays++;
    streakDate = addDaysToDateString(streakDate, -1);
  }

  // Gjennomsnitt per aktiv dag de siste 30 dagene.
  const windowStart = addDaysToDateString(today, -29);
  let windowTotal = 0;
  let activeDays = 0;
  for (const [date, seconds] of byDate) {
    if (date >= windowStart && date <= today && seconds > 0) {
      windowTotal += seconds;
      activeDays++;
    }
  }
  const averageActiveDaySeconds = activeDays > 0 ? Math.round(windowTotal / activeDays) : 0;

  return {
    todaySeconds,
    weekSeconds,
    monthSeconds,
    streakDays,
    averageActiveDaySeconds,
    bestDay: best,
  };
}
