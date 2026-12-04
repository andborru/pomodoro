import { describe, expect, it } from 'vitest';
import { csvToSessions, jsonToSessions, parseSessionsFile, sessionsToCsv } from './csv';
import type { FocusSession } from '../types';

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  const startedAt = new Date(2026, 11, 1, 9, 30, 0).getTime();
  return {
    id: 's1',
    date: '2026-12-01',
    startedAt,
    endedAt: startedAt + 25 * 60 * 1000,
    durationSeconds: 25 * 60,
    type: 'focus',
    ...overrides,
  };
}

describe('sessionsToCsv', () => {
  it('lager headerrad og én rad per økt', () => {
    const csv = sessionsToCsv([makeSession(), makeSession({ id: 's2', durationSeconds: 600 })]);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('id,date,startedAt,endedAt,durationSeconds,taskId');
    expect(lines).toHaveLength(3);
    expect(lines[1].startsWith('s1,2026-12-01,')).toBe(true);
  });

  it('tom taskId eksporteres som tom kolonne', () => {
    const csv = sessionsToCsv([makeSession()]);
    expect(csv.split('\n')[1].endsWith(',')).toBe(true);
  });

  it('escaper komma og hermetegn', () => {
    const csv = sessionsToCsv([makeSession({ id: 'a,b"c' })]);
    expect(csv).toContain('"a,b""c"');
  });
});

describe('csvToSessions', () => {
  it('roundtriper vår egen CSV-eksport', () => {
    const original = [
      makeSession(),
      makeSession({ id: 's2', date: '2026-12-02', durationSeconds: 600, taskId: 'task-9', startedAt: new Date(2026, 11, 2, 14, 0, 0).getTime() }),
    ];
    const parsed = csvToSessions(sessionsToCsv(original));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      id: 's1',
      date: '2026-12-01',
      durationSeconds: 1500,
      taskId: undefined,
    });
    expect(parsed[1]).toMatchObject({ id: 's2', durationSeconds: 600, taskId: 'task-9' });
    // Epoken skal overleve ISO-serialiseringen.
    expect(parsed[0].startedAt).toBe(original[0].startedAt);
    expect(parsed[1].startedAt).toBe(original[1].startedAt);
  });

  it('støtter CSV uten headerrad', () => {
    const iso = new Date(2026, 11, 1, 9, 30, 0).toISOString();
    const line = `s9,2026-12-01,${iso},${iso},900,`;
    const parsed = csvToSessions(line);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].durationSeconds).toBe(900);
  });

  it('kaster ved ugyldige rader', () => {
    const csv = 'id,date,startedAt,endedAt,durationSeconds,taskId\ns1,2026-12-01,ikke-en-dato,også,300,';
    expect(() => csvToSessions(csv)).toThrow(/Ugyldig rad/);
  });
});

describe('jsonToSessions', () => {
  it('godtar { sessions: [...] }-formatet fra eksporten', () => {
    const session = makeSession();
    const text = JSON.stringify({ app: 'focusly', version: 1, sessions: [session] });
    const parsed = jsonToSessions(text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual(session);
  });

  it('godtar en naken array', () => {
    const parsed = jsonToSessions(JSON.stringify([makeSession()]));
    expect(parsed).toHaveLength(1);
  });

  it('hopper over ugyldige rader men beholder gyldige', () => {
    const text = JSON.stringify([
      makeSession(),
      { id: 'x', startedAt: 'ikke-en-dato', durationSeconds: 300 },
      makeSession({ id: 's3' }),
    ]);
    const parsed = jsonToSessions(text);
    expect(parsed).toHaveLength(2);
  });

  it('genererer id når den mangler', () => {
    const parsed = jsonToSessions(JSON.stringify([{ startedAt: 1_800_000_000_000, endedAt: 1_800_000_090_000, durationSeconds: 900 }]));
    expect(parsed[0].id).toBeTruthy();
  });

  it('kaster når ingen gyldige økter finnes', () => {
    expect(() => jsonToSessions('{"sessions": []}')).toThrow(/Ingen gyldige/);
  });
});

describe('parseSessionsFile', () => {
  it('kjenner igjen JSON', () => {
    const parsed = parseSessionsFile(JSON.stringify([makeSession()]));
    expect(parsed).toHaveLength(1);
  });

  it('kjenner igjen CSV', () => {
    const parsed = parseSessionsFile(sessionsToCsv([makeSession()]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('s1');
  });
});
