import { describe, expect, it } from 'vitest';
import {
  MAX_MINUTES,
  MIN_MINUTES,
  actualFocusSeconds,
  clampMinutes,
  clampSessionsBeforeLong,
  durationMsFor,
  nextBreakMode,
  remainingMs,
} from './timer';
import type { Settings } from '../types';

const SETTINGS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  dailyGoalHours: 4,
  theme: 'dark',
  background: 'forest',
  masterVolume: 0.7,
  soundVolumes: { rain: 0.6, cafe: 0.5, waves: 0.6, brown: 0.5 },
  notificationsEnabled: true,
};

describe('durationMsFor', () => {
  it('bruker riktig varighet per modus', () => {
    expect(durationMsFor('focus', SETTINGS)).toBe(25 * 60_000);
    expect(durationMsFor('shortBreak', SETTINGS)).toBe(5 * 60_000);
    expect(durationMsFor('longBreak', SETTINGS)).toBe(15 * 60_000);
  });

  it('klemmer ugyldige verdier til 1–180 minutter', () => {
    expect(durationMsFor('focus', { ...SETTINGS, focusMinutes: 0 })).toBe(MIN_MINUTES * 60_000);
    expect(durationMsFor('focus', { ...SETTINGS, focusMinutes: 999 })).toBe(MAX_MINUTES * 60_000);
    expect(durationMsFor('focus', { ...SETTINGS, focusMinutes: Number.NaN })).toBe(25 * 60_000);
  });
});

describe('nextBreakMode', () => {
  it('gir kort pause de første N-1 øktene', () => {
    expect(nextBreakMode(1, SETTINGS)).toBe('shortBreak');
    expect(nextBreakMode(2, SETTINGS)).toBe('shortBreak');
    expect(nextBreakMode(3, SETTINGS)).toBe('shortBreak');
  });

  it('gir lang pause hver N. fullførte fokusøkt', () => {
    expect(nextBreakMode(4, SETTINGS)).toBe('longBreak');
    expect(nextBreakMode(8, SETTINGS)).toBe('longBreak');
  });

  it('respekterer endret interval (hver 2.)', () => {
    const settings = { ...SETTINGS, sessionsBeforeLongBreak: 2 };
    expect(nextBreakMode(1, settings)).toBe('shortBreak');
    expect(nextBreakMode(2, settings)).toBe('longBreak');
    expect(nextBreakMode(3, settings)).toBe('shortBreak');
    expect(nextBreakMode(4, settings)).toBe('longBreak');
  });

  it('avviser 0 fullførte økter', () => {
    expect(nextBreakMode(0, SETTINGS)).toBe('shortBreak');
  });
});

describe('actualFocusSeconds', () => {
  it('summerer akkumulert tid og pågående løp', () => {
    const now = 1_000_000;
    expect(actualFocusSeconds(30_000, now - 45_500, now)).toBe(75);
  });

  it('håndterer pause (segmentStart === null)', () => {
    expect(actualFocusSeconds(42_000, null, 999_999)).toBe(42);
  });

  it('ignorerer negative bidrag fra segmentet', () => {
    expect(actualFocusSeconds(10_000, 5_000, 1_000)).toBe(10);
  });
});

describe('remainingMs', () => {
  it('regner ut gjenstående tid', () => {
    expect(remainingMs(1_000_000, 750_000)).toBe(250_000);
  });

  it('klemmer aldri under null', () => {
    expect(remainingMs(500, 1_000)).toBe(0);
  });
});

describe('verdiklemmer', () => {
  it('clampMinutes holder 1–180 og runder av', () => {
    expect(clampMinutes(0)).toBe(1);
    expect(clampMinutes(25.4)).toBe(25);
    expect(clampMinutes(181)).toBe(180);
    expect(clampMinutes(Number.NaN)).toBe(25);
  });

  it('clampSessionsBeforeLong holder 1–12 og runder av', () => {
    expect(clampSessionsBeforeLong(0)).toBe(1);
    expect(clampSessionsBeforeLong(4.6)).toBe(5);
    expect(clampSessionsBeforeLong(99)).toBe(12);
    expect(clampSessionsBeforeLong(Number.NaN)).toBe(4);
  });
});
