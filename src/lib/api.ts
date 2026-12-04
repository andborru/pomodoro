/**
 * Typet API-klient mot Focusly-backend.
 *
 * Alle kall sender sesjonscookien automatisk (`credentials: 'include'`).
 * Typer kommer fra `shared/schemas.ts` – én kilde for server og klient.
 */

import type {
  ExportResponseDto,
  FocusSessionDto,
  FocusSessionPatchDto,
  ImportDto,
  LeaderboardResponseDto,
  MePatchDto,
  MeResponseDto,
  SettingsDto,
  SettingsPatchDto,
  StatsDailyRowDto,
  StatsSummaryDto,
  TaskDto,
  TaskPatchDto,
  UserDto,
} from '../../shared/schemas.js';
import type { FocusSession, Task } from '../types';
import { dateKey } from './stats';

/** Base-URL uten avsluttende skråstrek. */
export const API_URL =
  (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

/** Feil fra API-et – med maskinlesbar kode og HTTP-status. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Sesjonen er utløpt/ugyldig – brukeren må logge inn på nytt. */
  get isAuthError(): boolean {
    return this.status === 401;
  }

  /** Verdt å prøve igjen senere (nettverksgrubbe, rate-limit eller serverfeil). */
  get isRetryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

/**
 * Kalles automatisk når et kall svarer 401 – satt av auth-storen.
 * Holder api.ts fri fra sirkulære imports.
 */
let unauthenticatedHandler: (() => void) | null = null;

export function setUnauthenticatedHandler(handler: (() => void) | null): void {
  unauthenticatedHandler = handler;
}

async function request<T>(path: string, method: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Klarte ikke å nå serveren. Sjekk tilkoblingen.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let json: unknown;
  try {
    json = text.length > 0 ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    json = undefined;
  }

  if (!response.ok) {
    const errBody = (json as { error?: { code?: string; message?: string } } | undefined)?.error;
    if (response.status === 401) unauthenticatedHandler?.();
    throw new ApiError(
      response.status,
      errBody?.code ?? 'UNKNOWN',
      errBody?.message ?? `Uventet feil (${response.status}).`,
    );
  }

  return json as T;
}

/* ---------- DTO ↔ frontend-typer ---------- */

export function toTask(dto: TaskDto): Task {
  return {
    id: dto.id,
    title: dto.title,
    done: dto.done,
    estimatedPomodoros: dto.estimatedPomodoros ?? undefined,
    order: dto.order,
    createdAt: dto.createdAt,
  };
}

export function toTaskDto(task: Task): TaskDto {
  return {
    id: task.id,
    title: task.title,
    done: task.done,
    estimatedPomodoros: task.estimatedPomodoros ?? null,
    order: task.order,
    createdAt: task.createdAt,
  };
}

export function toFocusSession(dto: FocusSessionDto): FocusSession {
  const startedAt = dto.startedAt;
  const durationSeconds = dto.durationSeconds;
  return {
    id: dto.id,
    date: dto.date ?? dateKey(startedAt),
    startedAt,
    endedAt: dto.endedAt ?? startedAt + durationSeconds * 1000,
    durationSeconds,
    taskId: dto.taskId ?? undefined,
    type: 'focus',
  };
}

export function toSessionDto(session: FocusSession): FocusSessionDto {
  return {
    id: session.id,
    date: session.date,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    durationSeconds: session.durationSeconds,
    taskId: session.taskId ?? null,
    type: 'focus',
  };
}

/* ---------- Endepunkter ---------- */

export const api = {
  /* auth */
  requestCode: (email: string) =>
    request<{ sent: boolean }>('/api/auth/request-code', 'POST', { email }),
  verifyCode: (email: string, code: string) =>
    request<{ user: UserDto }>('/api/auth/verify-code', 'POST', { email, code }),
  logout: () => request<void>('/api/auth/logout', 'POST'),

  /* bruker */
  getMe: () => request<MeResponseDto>('/api/me', 'GET'),
  updateMe: (patch: MePatchDto) => request<{ user: UserDto }>('/api/me', 'PATCH', patch),
  deleteAccount: () => request<void>('/api/me', 'DELETE'),

  /* innstillinger */
  getSettings: () => request<{ settings: SettingsDto }>('/api/settings', 'GET'),
  putSettings: (patch: SettingsPatchDto) =>
    request<{ settings: SettingsDto }>('/api/settings', 'PUT', patch),

  /* oppgaver */
  listTasks: () => request<{ tasks: TaskDto[] }>('/api/tasks', 'GET'),
  upsertTask: (task: TaskDto) => request<{ task: TaskDto }>('/api/tasks', 'POST', task),
  patchTask: (id: string, patch: TaskPatchDto) =>
    request<{ task: TaskDto }>(`/api/tasks/${id}`, 'PATCH', patch),
  deleteTask: (id: string) => request<void>(`/api/tasks/${id}`, 'DELETE'),
  reorderTasks: (ids: string[]) =>
    request<{ updated: number }>('/api/tasks/reorder', 'POST', { ids }),

  /* fokusøkter */
  listSessions: () => request<{ sessions: FocusSessionDto[] }>('/api/sessions', 'GET'),
  upsertSession: (session: FocusSessionDto) =>
    request<{ session: FocusSessionDto }>('/api/sessions', 'POST', session),
  patchSession: (id: string, patch: FocusSessionPatchDto) =>
    request<{ session: FocusSessionDto }>(`/api/sessions/${id}`, 'PATCH', patch),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, 'DELETE'),

  /* statistikk (aggregert i databasen) */
  getStatsSummary: () => request<StatsSummaryDto>('/api/stats/summary', 'GET'),
  getStatsLeaderboard: (from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from != null) params.set('from', from);
    if (to != null) params.set('to', to);
    const query = params.toString();
    return request<LeaderboardResponseDto>(
      `/api/stats/leaderboard${query.length > 0 ? `?${query}` : ''}`,
      'GET',
    );
  },
  getStatsDaily: (from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from != null) params.set('from', from);
    if (to != null) params.set('to', to);
    const query = params.toString();
    return request<{ days: StatsDailyRowDto[] }>(
      `/api/stats/daily${query.length > 0 ? `?${query}` : ''}`,
      'GET',
    );
  },

  /* eksport/import */
  getExport: () => request<ExportResponseDto>('/api/export', 'GET'),
  importData: (data: ImportDto) =>
    request<{ imported: { tasks: number; sessions: number } }>('/api/import', 'POST', data),
};
