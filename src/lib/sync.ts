/**
 * Synkronisering mellom server og lokale zustand-butikker.
 *
 * Butikkene forblir appens kilde for UI (optimalistiske oppdateringer,
 * offline-vennlig); hydrering henter serverens sannhet ved innlogging og
 * fletter den med utestående endringer fra outboxen.
 */

import type { UserDto } from '../../shared/schemas.js';
import { api, toFocusSession, toTask } from './api';
import { clearOutbox, flushOutbox, pendingOps } from './outbox';
import { queryClient } from './queryClient';
import { storage } from './storage';
import { DEFAULT_SETTINGS, sanitizeSettings, useSettingsStore } from '../store/useSettingsStore';
import { useSessionsStore } from '../store/useSessionsStore';
import { useTasksStore } from '../store/useTasksStore';
import { useTimerStore } from '../store/useTimerStore';

/**
 * Henter bruker, innstillinger, oppgaver og økter fra serveren og legger
 * alt inn i de lokale butikkene. Utestående outbox-operasjoner legges oppå
 * serverdata (de representerer de nyeste lokale endringene) og sendes etterpå.
 * Kaster ApiError ved 401 (ikke innlogget) eller nettverksfeil.
 */
export async function hydrateAll(): Promise<UserDto> {
  const [me, taskList, sessionList] = await Promise.all([
    api.getMe(),
    api.listTasks(),
    api.listSessions(),
  ]);
  const ops = pendingOps();

  /* Innstillinger: server + eventuell utestående lokal endring. */
  const pendingSettings = ops.find((op) => op.kind === 'settings-put');
  const settingsFromServer = sanitizeSettings(me.settings);
  useSettingsStore.setState({
    settings:
      pendingSettings != null
        ? sanitizeSettings({ ...settingsFromServer, ...pendingSettings.settings })
        : settingsFromServer,
  });

  /* Oppgaver: server-rader + utestående upserts, minus utestående slettinger. */
  const taskDeletes = new Set(ops.filter((op) => op.kind === 'task-delete').map((op) => op.id));
  const tasksById = new Map<string, ReturnType<typeof toTask>>();
  for (const dto of taskList.tasks) tasksById.set(dto.id, toTask(dto));
  for (const op of ops) {
    if (op.kind === 'task-upsert') tasksById.set(op.task.id, toTask(op.task));
  }
  for (const id of taskDeletes) tasksById.delete(id);
  const activeTaskId = useTasksStore.getState().activeTaskId;
  useTasksStore.setState({
    tasks: [...tasksById.values()],
    activeTaskId: activeTaskId != null && tasksById.has(activeTaskId) ? activeTaskId : null,
  });

  /* Økter: server-rader + utestående upserts, minus utestående slettinger. */
  const sessionDeletes = new Set(
    ops.filter((op) => op.kind === 'session-delete').map((op) => op.id),
  );
  const sessionsById = new Map<string, ReturnType<typeof toFocusSession>>();
  for (const dto of sessionList.sessions) sessionsById.set(dto.id, toFocusSession(dto));
  for (const op of ops) {
    if (op.kind === 'session-upsert') sessionsById.set(op.session.id, toFocusSession(op.session));
  }
  for (const id of sessionDeletes) sessionsById.delete(id);
  useSessionsStore.setState({ sessions: [...sessionsById.values()] });

  /* Send alt som venter, og frisk opp serverbasert statistikk. */
  await flushOutbox();
  void queryClient.invalidateQueries({ queryKey: ['stats'] });

  return me.user;
}

/**
 * Nullstiller alle lokale spor ved utlogging/kontosletting:
 * butikker tilbake til standard, outbox og spørre-cacher tømmes.
 */
export function resetLocalData(): void {
  useSettingsStore.setState({ settings: DEFAULT_SETTINGS });
  useTasksStore.getState().clearAll();
  useSessionsStore.setState({ sessions: [] });
  useTimerStore.getState().discard();
  clearOutbox();
  queryClient.clear();
  // Fjern også persisterte kopier i localStorage, slik at neste bruker på
  // samme maskin ikke ser rester av forrige konto ved oppstart.
  for (const key of ['focusly:tasks', 'focusly:sessions', 'focusly:settings', 'focusly:timer']) {
    storage.removeItem(key);
  }
}
