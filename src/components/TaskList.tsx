import { useMemo, useState, type DragEvent } from 'react';
import { sortTasks, useTasksStore } from '../store/useTasksStore';
import { useSessionsStore } from '../store/useSessionsStore';
import { formatSeconds } from '../lib/time';
import type { Task } from '../types';
import {
  CheckIcon,
  GripIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  ArrowUpIcon,
  ArrowDownIcon,
} from './icons';

interface TaskItemProps {
  task: Task;
  isActive: boolean;
  focusSeconds: number;
  focusCount: number;
  isDragging: boolean;
  isDragOver: boolean;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onMove: (direction: -1 | 1) => void;
}

function TaskItem({
  task,
  isActive,
  focusSeconds,
  focusCount,
  isDragging,
  isDragOver,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onMove,
}: TaskItemProps) {
  const toggle = useTasksStore((s) => s.toggle);
  const remove = useTasksStore((s) => s.remove);
  const update = useTasksStore((s) => s.update);
  const setActive = useTasksStore((s) => s.setActive);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);

  const saveEdit = (): void => {
    const trimmed = draft.trim();
    if (trimmed.length > 0) update(task.id, { title: trimmed });
    else setDraft(task.title);
    setEditing(false);
  };

  return (
    <li
      draggable={!editing}
      onDragStart={onDragStart}
      onDragEnter={onDragEnter}
      onDragOver={(event: DragEvent) => event.preventDefault()}
      onDragEnd={onDragEnd}
      onDrop={(event) => {
        event.preventDefault();
        onDragEnd();
      }}
      className={`group relative flex items-start gap-2 rounded-xl px-2 py-2 transition ${
        isDragging ? 'opacity-40' : ''
      } ${isDragOver ? 'ring-2 ring-indigo-400/70' : ''} ${isActive ? 'bg-indigo-500/10' : 'hover:bg-white/20 dark:hover:bg-white/5'}`}
    >
      <span className="mt-1 cursor-grab text-slate-400 opacity-0 transition group-hover:opacity-60 focus-within:opacity-60" aria-hidden="true">
        <GripIcon size={16} />
      </span>

      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={`Merk ${task.title} som ${task.done ? 'ikke fullført' : 'fullført'}`}
        onClick={() => toggle(task.id)}
        className={`mt-0.5 inline-flex shrink-0 items-center justify-center rounded-md border transition ${
          task.done
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : 'border-current/40 hover:border-current'
        }`}
        style={{ height: 22, width: 22 }}
      >
        {task.done && <CheckIcon size={13} />}
      </button>

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={saveEdit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') saveEdit();
              if (event.key === 'Escape') {
                setDraft(task.title);
                setEditing(false);
              }
            }}
            autoFocus
            aria-label="Rediger oppgavetittel"
            className="w-full rounded-md bg-white/50 px-2 py-1 text-sm outline-none dark:bg-slate-950/40"
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => setActive(isActive ? null : task.id)}
              aria-pressed={isActive}
              className={`max-w-full truncate text-left text-sm font-medium ${
                task.done ? 'text-slate-500 line-through dark:text-slate-400' : ''
              }`}
              title={isActive ? 'Aktiv oppgave – klikk for å koble fra' : 'Sett som aktiv oppgave'}
            >
              {isActive && (
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-indigo-400 align-middle" aria-hidden="true" />
              )}
              {task.title}
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {task.estimatedPomodoros != null ? (
                <>
                  {focusCount}/{task.estimatedPomodoros} økter
                </>
              ) : (
                <>{focusCount} økter</>
              )}
              {focusSeconds > 0 && <> · {formatSeconds(focusSeconds)}</>}
            </span>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          aria-label={`Flytt ${task.title} opp`}
          onClick={() => onMove(-1)}
          className="rounded-md p-1 text-slate-500 transition hover:bg-white/25 dark:hover:bg-white/10"
        >
          <ArrowUpIcon size={14} />
        </button>
        <button
          type="button"
          aria-label={`Flytt ${task.title} ned`}
          onClick={() => onMove(1)}
          className="rounded-md p-1 text-slate-500 transition hover:bg-white/25 dark:hover:bg-white/10"
        >
          <ArrowDownIcon size={14} />
        </button>
        <button
          type="button"
          aria-label={`Rediger ${task.title}`}
          onClick={() => {
            setDraft(task.title);
            setEditing(true);
          }}
          className="rounded-md p-1 text-slate-500 transition hover:bg-white/25 dark:hover:bg-white/10"
        >
          <PencilIcon size={14} />
        </button>
        <button
          type="button"
          aria-label={`Slett ${task.title}`}
          onClick={() => remove(task.id)}
          className="rounded-md p-1 text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-500 dark:hover:bg-white/10"
        >
          <TrashIcon size={14} />
        </button>
      </div>
    </li>
  );
}

export function TaskList() {
  const rawTasks = useTasksStore((s) => s.tasks);
  const activeTaskId = useTasksStore((s) => s.activeTaskId);
  const addTask = useTasksStore((s) => s.add);
  const clearCompleted = useTasksStore((s) => s.clearCompleted);
  const reorder = useTasksStore((s) => s.reorder);
  const sessions = useSessionsStore((s) => s.sessions);

  const [title, setTitle] = useState('');
  const [estimate, setEstimate] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Sorteringen må ligge i useMemo (ikke i selectoren): selectoren må
  // returnere en stabil referanse, ellers ender React 19 i uendelig løkke.
  const tasks = useMemo(() => sortTasks(rawTasks), [rawTasks]);

  const { secondsByTask, countByTask } = useMemo(() => {
    const seconds = new Map<string, number>();
    const counts = new Map<string, number>();
    for (const session of sessions) {
      if (session.taskId == null) continue;
      seconds.set(session.taskId, (seconds.get(session.taskId) ?? 0) + session.durationSeconds);
      counts.set(session.taskId, (counts.get(session.taskId) ?? 0) + 1);
    }
    return { secondsByTask: seconds, countByTask: counts };
  }, [sessions]);

  const submit = (): void => {
    const estimated = Number.parseInt(estimate, 10);
    addTask(title, Number.isFinite(estimated) ? estimated : undefined);
    setTitle('');
    setEstimate('');
  };

  const move = (id: string, direction: -1 | 1): void => {
    const ids = tasks.map((t) => t.id);
    const index = ids.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    const [removed] = ids.splice(index, 1);
    ids.splice(target, 0, removed);
    reorder(ids);
  };

  const dropOn = (targetId: string): void => {
    if (draggingId == null || draggingId === targetId) return;
    const ids = tasks.map((t) => t.id);
    const from = ids.indexOf(draggingId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const [removed] = ids.splice(from, 1);
    ids.splice(to, 0, removed);
    reorder(ids);
  };

  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <section className="glass flex flex-col rounded-[2rem] p-5 sm:p-6" aria-label="Oppgaveliste">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Oppgaver</h2>
        {doneCount > 0 && (
          <button
            type="button"
            onClick={clearCompleted}
            className="text-xs font-medium text-slate-500 underline-offset-2 transition hover:underline dark:text-slate-400"
          >
            Rydd unna fullførte ({doneCount})
          </button>
        )}
      </header>

      <form
        className="mb-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor="new-task" className="sr-only">
          Ny oppgave
        </label>
        <input
          id="new-task"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Hva skal du fokusere på?"
          className="min-w-0 flex-1 rounded-xl bg-white/45 px-3 py-2 text-sm outline-none placeholder:text-slate-400 dark:bg-slate-950/35"
        />
        <label htmlFor="new-task-estimate" className="sr-only">
          Estimert antall pomodoroer (valgfritt)
        </label>
        <input
          id="new-task-estimate"
          value={estimate}
          onChange={(event) => setEstimate(event.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder="est."
          title="Estimert antall økter"
          aria-label="Estimert antall økter"
          className="w-12 rounded-xl bg-white/45 px-2 py-2 text-center text-sm outline-none dark:bg-slate-950/35"
        />
        <button
          type="submit"
          disabled={title.trim().length === 0}
          aria-label="Legg til oppgave"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:opacity-40"
        >
          <PlusIcon size={18} />
        </button>
      </form>

      {tasks.length === 0 ? (
        <p className="py-6 text-center text-sm opacity-70">
          Ingen oppgaver ennå. Legg til én for å komme i gang!
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Dine oppgaver">
          {tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              isActive={task.id === activeTaskId}
              focusSeconds={secondsByTask.get(task.id) ?? 0}
              focusCount={countByTask.get(task.id) ?? 0}
              isDragging={draggingId === task.id}
              isDragOver={dragOverId === task.id && draggingId !== task.id}
              onDragStart={() => setDraggingId(task.id)}
              onDragEnter={() => {
                setDragOverId(task.id);
                dropOn(task.id);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDragOverId(null);
              }}
              onMove={(direction) => move(task.id, direction)}
            />
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs opacity-60">
        Dra i håndtaket for å sortere, eller bruk piltastene. Klikk på en tittel for å gjøre den
        aktiv – fokustid knyttes da til oppgaven.
      </p>
    </section>
  );
}
