/** Hjelpere for tidssoner og lokale datoer (yyyy-MM-dd i brukerens sone). */

/**
 * Returnerer dato-nøkkelen (yyyy-MM-dd) for et tidspunkt i en gitt IANA-sone.
 * `en-CA` formatterer som yyyy-MM-dd.
 */
export function localDateInTimezone(epochMs: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(epochMs));
}

/** Dagens dato-nøkkel i en gitt sone. */
export function todayInTimezone(timeZone: string, now: Date = new Date()): string {
  return localDateInTimezone(now.getTime(), timeZone);
}

/** Legger til (eller trekker fra) hele dager på en yyyy-MM-dd-nøkkel. */
export function addDaysToDateString(date: string, days: number): string {
  // Midt på dagen unngår DST-kanter ved konvertering frem og tilbake.
  const base = new Date(`${date}T12:00:00`);
  base.setDate(base.getDate() + days);
  const y = String(base.getFullYear()).padStart(4, '0');
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Mandagen i uken som `date` (yyyy-MM-dd) ligger i. */
export function mondayOfDateString(date: string): string {
  const base = new Date(`${date}T12:00:00`);
  const weekday = (base.getDay() + 6) % 7; // mandag = 0
  return addDaysToDateString(date, -weekday);
}

/** Første dag i måneden for en yyyy-MM-dd-nøkkel. */
export function firstOfMonthDateString(date: string): string {
  return `${date.slice(0, 7)}-01`;
}
