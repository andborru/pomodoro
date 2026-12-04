import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { storage } from '../lib/storage';
import { toTaskDto } from '../lib/api';
import { enqueue } from '../lib/outbox';
import type { Task } from '../types';

interface TasksState {
  tasks: Task[];
  activeTaskId: string | null;
  add: (title: string, estimatedPomodoros?: number) => void;
  update: (id: string, patch: Partial<Omit<Task, 'id' | 'order'>>) => void;
  toggle: (id: string) => void;
  remove: (id: string) => void;
  reorder: (orderedIds: string[]) => void;
  setActive: (id: string | null) => void;
  clearCompleted: () => void;
  /** Nullstiller lokalt (ved utlogging) – sender ingenting til serveren. */
  clearAll: () => void;
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => a.order - b.order);
}

export const useTasksStore = create<TasksState>()(
  persist(
    (set, get) => ({
      tasks: [],
      activeTaskId: null,

      add: (title, estimatedPomodoros) => {
        const trimmed = title.trim();
        if (trimmed.length === 0) return;
        const maxOrder = get().tasks.reduce((max, t) => Math.max(max, t.order), -1);
        const task: Task = {
          id: crypto.randomUUID(),
          title: trimmed,
          done: false,
          estimatedPomodoros: estimatedPomodoros != null && estimatedPomodoros > 0 ? estimatedPomodoros : undefined,
          order: maxOrder + 1,
          createdAt: Date.now(),
        };
        set((state) => ({ tasks: [...state.tasks, task] }));
        enqueue({ key: `task-upsert:${task.id}`, kind: 'task-upsert', task: toTaskDto(task) });
      },

      update: (id, patch) => {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        }));
        const next = get().tasks.find((t) => t.id === id);
        if (next != null) {
          enqueue({ key: `task-upsert:${id}`, kind: 'task-upsert', task: toTaskDto(next) });
        }
      },

      toggle: (id) => {
        set((state) => {
          const tasks = state.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
          const active = state.activeTaskId;
          // En fullført oppgave kan ikke lenger være aktiv.
          const activeTaskId = active != null && tasks.find((t) => t.id === active)?.done ? null : active;
          return { tasks, activeTaskId };
        });
        const next = get().tasks.find((t) => t.id === id);
        if (next != null) {
          enqueue({ key: `task-upsert:${id}`, kind: 'task-upsert', task: toTaskDto(next) });
        }
      },

      remove: (id) => {
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
          activeTaskId: state.activeTaskId === id ? null : state.activeTaskId,
        }));
        enqueue({ key: `task-delete:${id}`, kind: 'task-delete', id });
      },

      reorder: (orderedIds) => {
        const orderMap = new Map(orderedIds.map((id, index) => [id, index]));
        set((state) => ({
          tasks: sortTasks(
            state.tasks.map((t) => ({ ...t, order: orderMap.get(t.id) ?? t.order })),
          ),
        }));
        enqueue({ key: 'task-reorder', kind: 'task-reorder', ids: orderedIds });
      },

      setActive: (id) => set({ activeTaskId: id }),

      clearCompleted: () => {
        const removed = get().tasks.filter((t) => t.done);
        set((state) => ({
          tasks: state.tasks.filter((t) => !t.done),
          activeTaskId: state.activeTaskId != null && state.tasks.find((t) => t.id === state.activeTaskId)?.done
            ? null
            : state.activeTaskId,
        }));
        for (const task of removed) {
          enqueue({ key: `task-delete:${task.id}`, kind: 'task-delete', id: task.id });
        }
      },

      clearAll: () => set({ tasks: [], activeTaskId: null }),
    }),
    {
      name: 'focusly:tasks',
      storage: createJSONStorage(() => storage),
    },
  ),
);

/**
 * Sorterte oppgaver på `order`.
 *
 * OBS: returnerer en ny array ved hvert kall. Bruk den med useMemo i
 * komponenter – ALDRI direkte som selector til useTasksStore, for React 19
 * krever stabil snapshot-referanse (ny array hver gang = uendelig løkke).
 */
export { sortTasks };
