import { useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { nb } from 'date-fns/locale';
import { useSessionsStore } from '../store/useSessionsStore';
import { useTasksStore } from '../store/useTasksStore';
import { exportSessionsCsv, exportSessionsJson, readTextFile } from '../lib/exportImport';
import { parseSessionsFile } from '../lib/csv';
import type { FocusSession } from '../types';
import { Modal } from './Modal';
import { PencilIcon, TrashIcon, DownloadIcon, UploadIcon, PlusIcon } from './icons';

interface FormState {
  id: string | null;
  date: string;
  time: string;
  minutes: string;
  taskId: string;
}

const EMPTY_FORM: FormState = { id: null, date: '', time: '09:00', minutes: '25', taskId: '' };

function toFormState(session: FocusSession): FormState {
  const start = new Date(session.startedAt);
  return {
    id: session.id,
    date: format(start, 'yyyy-MM-dd'),
    time: format(start, 'HH:mm'),
    minutes: String(Math.round(session.durationSeconds / 60)),
    taskId: session.taskId ?? '',
  };
}

export function SessionHistory() {
  const sessions = useSessionsStore((s) => s.sessions);
  const addSession = useSessionsStore((s) => s.add);
  const updateSession = useSessionsStore((s) => s.update);
  const removeSession = useSessionsStore((s) => s.remove);
  const importSessions = useSessionsStore((s) => s.importSessions);
  const tasks = useTasksStore((s) => s.tasks);

  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(
    () => [...sessions].sort((a, b) => b.startedAt - a.startedAt),
    [sessions],
  );

  const taskTitle = (taskId?: string): string => {
    if (taskId == null) return '–';
    return tasks.find((t) => t.id === taskId)?.title ?? '–';
  };

  const submitForm = (): void => {
    if (form == null) return;
    const minutes = Number(form.minutes);
    if (!form.date || !form.time) {
      setError('Både dato og starttid må fylles ut.');
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 24 * 60) {
      setError('Varigheten må være mellom 1 og 1440 minutter.');
      return;
    }
    const startedAt = new Date(`${form.date}T${form.time}`).getTime();
    if (Number.isNaN(startedAt)) {
      setError('Ugyldig dato eller starttid.');
      return;
    }
    const durationSeconds = Math.round(minutes * 60);
    const endedAt = startedAt + durationSeconds * 1000;
    const taskId = form.taskId.length > 0 ? form.taskId : undefined;
    if (form.id != null) {
      updateSession(form.id, { startedAt, endedAt, durationSeconds, taskId });
    } else {
      addSession({ startedAt, endedAt, durationSeconds, taskId });
    }
    setForm(null);
    setError(null);
  };

  const handleImportFile = async (file: File): Promise<void> => {
    try {
      const text = await readTextFile(file);
      const parsed = parseSessionsFile(text);
      const replace = window.confirm(
        `Filen inneholder ${parsed.length} økter.\n\nOK = erstatt all eksisterende historikk\nAvbryt = flett inn i eksisterende historikk`,
      );
      const result = importSessions(parsed, replace ? 'replace' : 'merge');
      window.alert(
        `Import fullført: ${result.added} økter lagt til, ${result.skipped} hoppet over (duplikater).`,
      );
    } catch (err) {
      window.alert(`Import feilet: ${err instanceof Error ? err.message : 'ukjent feil'}`);
    }
  };

  return (
    <section className="glass rounded-3xl p-5 sm:p-6" aria-label="Økthistorikk">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Historikk</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setForm({ ...EMPTY_FORM, date: format(new Date(), 'yyyy-MM-dd') });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 font-medium text-white transition hover:bg-indigo-400"
          >
            <PlusIcon size={15} />
            Legg til økt
          </button>
          <button
            type="button"
            onClick={() => exportSessionsJson(sorted)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/30 px-3 py-1.5 font-medium transition hover:bg-white/50 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
          >
            <DownloadIcon size={15} />
            JSON
          </button>
          <button
            type="button"
            onClick={() => exportSessionsCsv(sorted)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/30 px-3 py-1.5 font-medium transition hover:bg-white/50 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
          >
            <DownloadIcon size={15} />
            CSV
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/30 px-3 py-1.5 font-medium transition hover:bg-white/50 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
          >
            <UploadIcon size={15} />
            Importer
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            className="sr-only"
            aria-label="Importer historikk fra JSON- eller CSV-fil"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file != null) void handleImportFile(file);
              event.target.value = '';
            }}
          />
        </div>
      </div>

      {sessions.length === 0 ? (
        <p className="py-6 text-center text-sm opacity-70">
          Ingen økter ennå. Fullfør en fokusøkt – eller legg til en manuelt hvis du glemte å
          starte timeren.
        </p>
      ) : (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider opacity-60">
              <tr>
                <th scope="col" className="py-2 pr-3">Dato</th>
                <th scope="col" className="py-2 pr-3">Start</th>
                <th scope="col" className="py-2 pr-3">Varighet</th>
                <th scope="col" className="hidden py-2 pr-3 sm:table-cell">Oppgave</th>
                <th scope="col" className="w-20 py-2 text-right">Handlinger</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((session) => (
                <tr key={session.id} className="border-t border-current/10">
                  <td className="py-2 pr-3 tabular-nums">
                    {format(new Date(`${session.date}T12:00:00`), 'd. MMM', { locale: nb })}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">
                    {format(new Date(session.startedAt), 'HH:mm')}
                  </td>
                  <td className="py-2 pr-3 tabular-nums">
                    {Math.round(session.durationSeconds / 60)} min
                  </td>
                  <td className="hidden max-w-40 truncate py-2 pr-3 opacity-80 sm:table-cell">
                    {taskTitle(session.taskId)}
                  </td>
                  <td className="py-2 text-right">
                    <span className="inline-flex gap-1">
                      <button
                        type="button"
                        aria-label={`Rediger økt fra ${format(new Date(session.startedAt), 'd. MMM HH:mm')}`}
                        onClick={() => {
                          setError(null);
                          setForm(toFormState(session));
                        }}
                        className="rounded-md p-1 transition hover:bg-white/30 dark:hover:bg-white/10"
                      >
                        <PencilIcon size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Slett økt fra ${format(new Date(session.startedAt), 'd. MMM HH:mm')}`}
                        onClick={() => removeSession(session.id)}
                        className="rounded-md p-1 transition hover:bg-rose-500/20 hover:text-rose-500 dark:hover:bg-white/10"
                      >
                        <TrashIcon size={15} />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={form != null}
        title={form?.id != null ? 'Rediger økt' : 'Legg til økt'}
        onClose={() => {
          setForm(null);
          setError(null);
        }}
      >
        {form != null && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitForm();
            }}
          >
            <div className="flex flex-wrap gap-3">
              <label className="flex flex-1 flex-col gap-1 text-sm">
                <span className="opacity-70">Dato</span>
                <input
                  type="date"
                  value={form.date}
                  required
                  onChange={(event) => setForm({ ...form, date: event.target.value })}
                  className="rounded-xl bg-white/45 px-3 py-2 outline-none dark:bg-slate-950/35"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-sm">
                <span className="opacity-70">Starttid</span>
                <input
                  type="time"
                  value={form.time}
                  required
                  onChange={(event) => setForm({ ...form, time: event.target.value })}
                  className="rounded-xl bg-white/45 px-3 py-2 outline-none dark:bg-slate-950/35"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-sm">
                <span className="opacity-70">Varighet (min)</span>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  inputMode="numeric"
                  value={form.minutes}
                  required
                  onChange={(event) => setForm({ ...form, minutes: event.target.value })}
                  className="rounded-xl bg-white/45 px-3 py-2 tabular-nums outline-none dark:bg-slate-950/35"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-sm">
              <span className="opacity-70">Oppgave (valgfritt)</span>
              <select
                value={form.taskId}
                onChange={(event) => setForm({ ...form, taskId: event.target.value })}
                className="rounded-xl bg-white/45 px-3 py-2 outline-none dark:bg-slate-950/35"
              >
                <option value="">Ingen oppgave</option>
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            </label>

            {error && <p className="text-sm text-amber-300">{error}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setForm(null);
                  setError(null);
                }}
                className="rounded-xl bg-white/30 px-4 py-2 text-sm font-medium transition hover:bg-white/50 dark:bg-slate-950/30 dark:hover:bg-slate-950/50"
              >
                Avbryt
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400"
              >
                Lagre
              </button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
