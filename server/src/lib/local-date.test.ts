import { describe, expect, it } from 'vitest';
import {
  addDaysToDateString,
  firstOfMonthDateString,
  localDateInTimezone,
  mondayOfDateString,
  todayInTimezone,
} from './local-date.js';

describe('localDateInTimezone', () => {
  it('håndterer vintertid rundt midnatt', () => {
    const instant = Date.UTC(2026, 11, 3, 23, 30); // 23:30 UTC
    expect(localDateInTimezone(instant, 'Europe/Oslo')).toBe('2026-12-04'); // UTC+1 → 00:30 neste dag
    expect(localDateInTimezone(instant, 'UTC')).toBe('2026-12-03');
    expect(localDateInTimezone(instant, 'America/New_York')).toBe('2026-12-03'); // 18:30 samme dag
  });

  it('håndterer sommertid rundt midnatt', () => {
    const juli = Date.UTC(2026, 6, 3, 23, 30); // 23:30 UTC
    expect(localDateInTimezone(juli, 'Europe/Oslo')).toBe('2026-07-04'); // UTC+2 → 01:30 neste dag
  });
});

describe('todayInTimezone', () => {
  it('bruker oppgitt tidspunkt og sone', () => {
    const nå = new Date('2026-05-10T14:00:00Z');
    expect(todayInTimezone('UTC', nå)).toBe('2026-05-10');
    expect(todayInTimezone('Asia/Tokyo', nå)).toBe('2026-05-10'); // 23:00 samme dag
    expect(todayInTimezone('Pacific/Kiritimati', nå)).toBe('2026-05-11'); // UTC+14 → 04:00 neste dag
  });
});

describe('addDaysToDateString', () => {
  it('hopper over månedsskifte og skuddår', () => {
    expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateString('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysToDateString('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('tåler sommertidsskifte (middagsanker)', () => {
    expect(addDaysToDateString('2026-03-28', 2)).toBe('2026-03-30');
  });
});

describe('mondayOfDateString', () => {
  it('finner mandagen i uken', () => {
    expect(mondayOfDateString('2026-12-04')).toBe('2026-11-30'); // fredag
    expect(mondayOfDateString('2026-12-06')).toBe('2026-11-30'); // søndag
    expect(mondayOfDateString('2026-11-30')).toBe('2026-11-30'); // selve mandagen
  });
});

describe('firstOfMonthDateString', () => {
  it('returnerer første dag i måneden', () => {
    expect(firstOfMonthDateString('2026-12-17')).toBe('2026-12-01');
  });
});
