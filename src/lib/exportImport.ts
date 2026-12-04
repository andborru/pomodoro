/** Eksport av historikk som JSON/CSV-fil. */

import { format } from 'date-fns';
import type { FocusSession } from '../types';
import { sessionsToCsv } from './csv';

function downloadFile(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function stamp(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function exportSessionsJson(sessions: FocusSession[]): void {
  const payload = {
    app: 'focusly',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions,
  };
  downloadFile(`focusly-historikk-${stamp()}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

export function exportSessionsCsv(sessions: FocusSession[]): void {
  downloadFile(`focusly-historikk-${stamp()}.csv`, sessionsToCsv(sessions), 'text/csv');
}

/** Leser en valgt fil som tekst. */
export function readTextFile(file: File): Promise<string> {
  return file.text();
}
