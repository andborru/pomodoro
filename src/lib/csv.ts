/** CSV-hjelpere for fokusøkter (eksport/import). */

import { format } from 'date-fns';
import type { FocusSession } from '../types';

const HEADERS = ['id', 'date', 'startedAt', 'endedAt', 'durationSeconds', 'taskId'] as const;

export function sessionsToCsv(sessions: FocusSession[]): string {
  const escape = (value: string): string =>
    /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  const lines = [HEADERS.join(',')];
  for (const s of sessions) {
    lines.push(
      [
        s.id,
        s.date,
        new Date(s.startedAt).toISOString(),
        new Date(s.endedAt).toISOString(),
        String(s.durationSeconds),
        s.taskId ?? '',
      ]
        .map(escape)
        .join(','),
    );
  }
  return lines.join('\n');
}

/** Splitter én CSV-linje og håndterer hermetegn. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      out.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  out.push(current);
  return out;
}

/** Parser CSV-tekst til fokusøkter. Kaster ved ugyldige rader. */
export function csvToSessions(text: string): FocusSession[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const first = splitCsvLine(lines[0]).map((v) => v.trim().toLowerCase());
  const hasHeader = first[0] === 'id';
  const rows = hasHeader ? lines.slice(1) : lines;
  // Kolonnene følger HEADERS-rekkefølgen (id,date,startedAt,endedAt,duration,taskId),
  // med eller uten headerrad.
  const sessions: FocusSession[] = [];
  for (const line of rows) {
    const cells = splitCsvLine(line);
    const startedAtMs = Date.parse(cells[2] ?? '');
    const duration = Number.parseInt(cells[4] ?? '', 10);
    if (Number.isNaN(startedAtMs) || Number.isNaN(duration) || duration <= 0) {
      throw new Error(`Ugyldig rad i CSV: ${line.slice(0, 60)}…`);
    }
    const startedAt = startedAtMs;
    const endedAtMs = Date.parse(cells[3] ?? '');
    const endedAt = Number.isNaN(endedAtMs) ? startedAt + duration * 1000 : endedAtMs;
    const id = cells[0] ?? '';
    const taskId = cells[5] ?? '';
    sessions.push({
      id: id.length > 0 ? id : crypto.randomUUID(),
      date: format(startedAt, 'yyyy-MM-dd'),
      startedAt,
      endedAt: Math.max(endedAt, startedAt + duration * 1000),
      durationSeconds: duration,
      taskId: taskId.length > 0 ? taskId : undefined,
      type: 'focus',
    });
  }
  return sessions;
}

/** Tolerant JSON-parser: godtar rå array eller { sessions: [...] }. */
export function jsonToSessions(text: string): FocusSession[] {
  const parsed: unknown = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : (parsed as { sessions?: unknown[] })?.sessions;
  if (!Array.isArray(list)) throw new Error('JSON-filen inneholder ikke en liste med økter.');
  const sessions: FocusSession[] = [];
  for (const raw of list) {
    if (typeof raw !== 'object' || raw == null) continue;
    const row = raw as Record<string, unknown>;
    const startedAtRaw = typeof row.startedAt === 'string' ? Date.parse(row.startedAt) : Number(row.startedAt);
    const duration = Number(row.durationSeconds);
    if (!Number.isFinite(startedAtRaw) || startedAtRaw <= 0 || !Number.isFinite(duration) || duration <= 0) {
      continue;
    }
    const startedAt = startedAtRaw;
    const endedAtRaw =
      typeof row.endedAt === 'string' ? Date.parse(row.endedAt) : Number(row.endedAt);
    const endedAt = Number.isFinite(endedAtRaw) && endedAtRaw > startedAt ? endedAtRaw : startedAt + duration * 1000;
    const taskId = typeof row.taskId === 'string' && row.taskId.length > 0 ? row.taskId : undefined;
    sessions.push({
      id: typeof row.id === 'string' && row.id.length > 0 ? row.id : crypto.randomUUID(),
      date: typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : format(startedAt, 'yyyy-MM-dd'),
      startedAt,
      endedAt,
      durationSeconds: Math.round(duration),
      taskId,
      type: 'focus',
    });
  }
  if (sessions.length === 0) throw new Error('Ingen gyldige økter funnet i filen.');
  return sessions;
}

/** Gjenkjenner format (JSON eller CSV) og returnerer økter. */
export function parseSessionsFile(text: string): FocusSession[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return jsonToSessions(trimmed);
  return csvToSessions(trimmed);
}


