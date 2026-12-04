import { describe, expect, it } from 'vitest';
import { clamp, clampMinutes as clampMin, clampSessionsBeforeLong, formatClock, formatHours, formatSeconds } from './time';

describe('formatClock', () => {
  it('formatterer under én time som mm:ss', () => {
    expect(formatClock(25 * 60_000)).toBe('25:00');
    expect(formatClock(24 * 60_000 + 13_000)).toBe('24:13');
    expect(formatClock(59_000)).toBe('0:59');
  });

  it('formatterer over én time som t:mm:ss', () => {
    expect(formatClock(60 * 60_000)).toBe('1:00:00');
    expect(formatClock(90 * 60_000)).toBe('1:30:00');
  });

  it('runder opp og klemmer negativ tid', () => {
    expect(formatClock(1_400)).toBe('0:02');
    expect(formatClock(-5_000)).toBe('0:00');
  });
});

describe('formatHours', () => {
  it('formatterer rene timer uten minutter', () => {
    expect(formatHours(2)).toBe('2 t');
  });

  it('formatterer timer og minutter', () => {
    expect(formatHours(2.25)).toBe('2 t 15 min');
  });

  it('formatterer under én time som minutter', () => {
    expect(formatHours(0.75)).toBe('45 min');
  });

  it('returnerer "0" for null og negative verdier', () => {
    expect(formatHours(0)).toBe('0');
    expect(formatHours(-3)).toBe('0');
  });
});

describe('formatSeconds', () => {
  it('konverterer sekunder til lesbar tekst', () => {
    expect(formatSeconds(3600)).toBe('1 t');
    expect(formatSeconds(5400)).toBe('1 t 30 min');
    expect(formatSeconds(2700)).toBe('45 min');
  });
});

describe('clamp-hjelpere i time.ts', () => {
  it('clamp holder verdier innenfor intervallet', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('clampMinutes returnerer trygg default for ugyldig input', () => {
    expect(clampMin(undefined)).toBe(25);
    expect(clampMin(Number.NaN)).toBe(25);
  });

  it('clampSessionsBeforeLong returnerer trygg default for ugyldig input', () => {
    expect(clampSessionsBeforeLong(undefined)).toBe(4);
    expect(clampSessionsBeforeLong(Number.NaN)).toBe(4);
  });
});
