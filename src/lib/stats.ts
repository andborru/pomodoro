/** Rene statistikkfunksjoner over fokusøkter. Alt kan enhetstestes. */

import { addDays, addWeeks, format, startOfDay, startOfMonth, startOfWeek, subDays } from 'date-fns';
import { nb } from 'date-fns/locale';
import type { FocusSession } from '../types';

export function dateKey(date: number | Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Fra/til-datoer (yyyy-MM-dd) for uken `weekOffset` fra nå: mandag–søndag. */
export function weekRange(now: Date = new Date(), weekOffset = 0): { from: string; to: string } {
  const mandag = addWeeks(startOfWeek(now, { weekStartsOn: 1 }), weekOffset);
  return { from: dateKey(mandag), to: dateKey(addDays(mandag, 6)) };
}

/** Totalt sekunder per dato (yyyy-MM-dd). */
export function secondsByDate(sessions: FocusSession[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const session of sessions) {
    const key = session.date || dateKey(session.startedAt);
    map.set(key, (map.get(key) ?? 0) + session.durationSeconds);
  }
  return map;
}

export function totalSeconds(sessions: FocusSession[]): number {
  return sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
}

/** Sum innenfor et datointervall (inklusive begge ender, lokal tid). */
export function secondsInRange(sessions: FocusSession[], from: Date, to: Date): number {
  const start = dateKey(from);
  const end = dateKey(to);
  let sum = 0;
  for (const s of sessions) {
    const key = s.date || dateKey(s.startedAt);
    if (key >= start && key <= end) sum += s.durationSeconds;
  }
  return sum;
}

export function secondsToday(sessions: FocusSession[], now: Date = new Date()): number {
  return secondsInRange(sessions, now, now);
}

export function secondsThisWeek(sessions: FocusSession[], now: Date = new Date()): number {
  // Uken starter på mandag (norsk standard).
  return secondsInRange(sessions, startOfWeek(now, { weekStartsOn: 1 }), now);
}

export function secondsThisMonth(sessions: FocusSession[], now: Date = new Date()): number {
  return secondsInRange(sessions, startOfMonth(now), now);
}

export interface DayPoint {
  date: string;
  dayLabel: string;
  weekday: string;
  seconds: number;
  hours: number;
}

/** Serie med én post per dag de siste `days` dagene, eldst først. */
export function lastNDaysSeries(sessions: FocusSession[], days: number, now: Date = new Date()): DayPoint[] {
  const byDate = secondsByDate(sessions);
  const today = startOfDay(now);
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = subDays(today, i);
    const key = dateKey(day);
    const seconds = byDate.get(key) ?? 0;
    out.push({
      date: key,
      dayLabel: format(day, 'd.M', { locale: nb }),
      weekday: format(day, 'EEEEEE', { locale: nb }),
      seconds,
      hours: Math.round((seconds / 3600) * 100) / 100,
    });
  }
  return out;
}

/**
 * Samme serieform som lastNDaysSeries, men med dag-totaler som serveren har
 * aggregert i databasen (`/api/stats/daily`) i stedet for rå økter.
 */
export function dailyRowsToSeries(
  rows: ReadonlyArray<{ date: string; totalSeconds: number }>,
  days: number,
  now: Date = new Date(),
): DayPoint[] {
  const byDate = new Map(rows.map((row) => [row.date, row.totalSeconds]));
  const today = startOfDay(now);
  const out: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = subDays(today, i);
    const key = dateKey(day);
    const seconds = byDate.get(key) ?? 0;
    out.push({
      date: key,
      dayLabel: format(day, 'd.M', { locale: nb }),
      weekday: format(day, 'EEEEEE', { locale: nb }),
      seconds,
      hours: Math.round((seconds / 3600) * 100) / 100,
    });
  }
  return out;
}

/**
 * Nåværende streak: antall dager på rad med minst én fokusøkt.
 * Hvis i dag ikke har økter enda, telles det fra i går (streaken lever fortsatt).
 */
export function currentStreak(sessions: FocusSession[], now: Date = new Date()): number {
  const byDate = secondsByDate(sessions);
  let day = startOfDay(now);
  if ((byDate.get(dateKey(day)) ?? 0) <= 0) day = subDays(day, 1);
  let streak = 0;
  while ((byDate.get(dateKey(day)) ?? 0) > 0) {
    streak++;
    day = subDays(day, 1);
  }
  return streak;
}

export interface BestDay {
  date: string;
  seconds: number;
}

/** Dagen med mest fokustid totalt. */
export function bestDay(sessions: FocusSession[]): BestDay | null {
  let best: BestDay | null = null;
  for (const [date, seconds] of secondsByDate(sessions)) {
    if (seconds > 0 && (best == null || seconds > best.seconds)) best = { date, seconds };
  }
  return best;
}

/** Gjennomsnitt per aktiv dag de siste `windowDays` dagene. */
export function averageActiveDaySeconds(
  sessions: FocusSession[],
  windowDays = 30,
  now: Date = new Date(),
): number {
  const start = subDays(startOfDay(now), windowDays - 1);
  const total = secondsInRange(sessions, start, now);
  if (total <= 0) return 0;
  const byDate = secondsByDate(sessions);
  let activeDays = 0;
  for (let i = 0; i < windowDays; i++) {
    if ((byDate.get(dateKey(addDays(start, i))) ?? 0) > 0) activeDays++;
  }
  return activeDays > 0 ? Math.round(total / activeDays) : 0;
}

/** Nivå 0–4 for heatmap-farge, skalert mot dagens mål. */
export function heatLevel(hours: number, goalHours: number): number {
  if (hours <= 0) return 0;
  const goal = goalHours > 0 ? goalHours : 4;
  const level = Math.ceil((hours / goal) * 4);
  return Math.min(4, Math.max(1, level));
}
