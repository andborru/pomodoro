/** Hjelpefunksjoner for tidsformattering. */

/** Formatterer millisekunder som mm:ss (eller t:mm:ss over én time). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes);
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Formatterer desimaltimer som "2 t 15 min" / "45 min" / "0". */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return '0';
  const h = Math.floor(hours);
  const minutes = Math.round((hours - h) * 60);
  if (h === 0) return `${minutes} min`;
  return minutes > 0 ? `${h} t ${minutes} min` : `${h} t`;
}

/** Formatterer sekunder som "1 t 32 min". */
export function formatSeconds(seconds: number): string {
  return formatHours(seconds / 3600);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Øktlengde i minutter: alltid heltall i intervallet 1–180. */
export function clampMinutes(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return 25;
  return Math.round(clamp(value, 1, 180));
}

/** Antall fokusøkter før lang pause: heltall i intervallet 2–12. */
export function clampSessionsBeforeLong(value: number | undefined): number {
  if (value == null || !Number.isFinite(value)) return 4;
  return Math.round(clamp(value, 2, 12));
}
