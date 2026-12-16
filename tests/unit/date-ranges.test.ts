import { describe, expect, test } from 'vitest';
import type { DateInfo } from '../../src/core/date-detect';
import { describeDate, quickRanges, splitDateTime, wallClock } from '../../src/core/date-ranges';

// 2026-03-10 23:30 UTC: already the 11th in Berlin (+60), still the 10th in New York (-240).
const NOW = new Date(Date.UTC(2026, 2, 10, 23, 30, 15));
const BERLIN = 60;
const NEW_YORK = -240;
const TOKYO = 540;

const value = (info: DateInfo, label: string, offset: number) => {
  const range = quickRanges(info).find((r) => r.label === label);
  if (!range) throw new Error(`no range ${label}`);
  return range.value(NOW, offset);
};

const DATE: DateInfo = { kind: 'date' };
const datetime = (time: string, tz: string): DateInfo => ({ kind: 'datetime', date: '2026-01-01', time, tz });

describe('wallClock', () => {
  test('Z is UTC, an offset is that offset, no zone is local', () => {
    expect(wallClock(NOW, 'Z', BERLIN).toISOString()).toBe('2026-03-10T23:30:15.000Z');
    expect(wallClock(NOW, '+02:00', BERLIN).toISOString()).toBe('2026-03-11T01:30:15.000Z');
    expect(wallClock(NOW, '-0530', BERLIN).toISOString()).toBe('2026-03-10T18:00:15.000Z');
    expect(wallClock(NOW, '', BERLIN).toISOString()).toBe('2026-03-11T00:30:15.000Z');
  });
});

describe('quickRanges for a date', () => {
  test('Today is the local date, not the UTC one', () => {
    expect(value(DATE, 'Today', BERLIN)).toBe('2026-03-11');
    expect(value(DATE, 'Today', NEW_YORK)).toBe('2026-03-10');
    expect(value(DATE, 'Today', 0)).toBe('2026-03-10');
  });

  test('relative days and calendar ranges', () => {
    expect(value(DATE, 'Yesterday', TOKYO)).toBe('2026-03-10');
    expect(value(DATE, 'Tomorrow', TOKYO)).toBe('2026-03-12');
    expect(value(DATE, '+30 days', 0)).toBe('2026-04-09');
    // 2026-03-10 is a Tuesday; the week starts on Monday.
    expect(value(DATE, 'Start of week', 0)).toBe('2026-03-09');
    expect(value(DATE, 'End of month', 0)).toBe('2026-03-31');
  });
});

describe('quickRanges for a datetime', () => {
  test('keeps the zone suffix and writes the wall clock of that zone', () => {
    expect(value(datetime('10:00:00', 'Z'), 'Now', BERLIN)).toBe('2026-03-10T23:30:15Z');
    expect(value(datetime('10:00:00', '+09:00'), 'Now', BERLIN)).toBe('2026-03-11T08:30:15+09:00');
  });

  test('a datetime with no zone is local time', () => {
    expect(value(datetime('10:00', ''), 'Now', NEW_YORK)).toBe('2026-03-10T19:30');
    expect(value(datetime('10:00:00', ''), 'Start of day', BERLIN)).toBe('2026-03-11T00:00:00');
  });

  test('keeps seconds only when the value had them', () => {
    expect(value(datetime('10:00', 'Z'), '1 hour ago', 0)).toBe('2026-03-10T22:30Z');
    expect(value(datetime('10:00:00', 'Z'), '1 hour ago', 0)).toBe('2026-03-10T22:30:15Z');
  });
});

describe('splitDateTime', () => {
  test('drops the zone from the time', () => {
    expect(splitDateTime('2026-07-15T13:30:00Z', 'datetime')).toEqual({ date: '2026-07-15', time: '13:30:00' });
    expect(splitDateTime('2026-07-15T13:30+0200', 'datetime')).toEqual({ date: '2026-07-15', time: '13:30' });
    expect(splitDateTime('2026-07-15', 'date')).toEqual({ date: '2026-07-15', time: '' });
  });
});

describe('describeDate', () => {
  test('reads relative to the local today', () => {
    expect(describeDate('2026-03-11', NOW, BERLIN)).toBe('Wed, 11 Mar 2026 · today');
    expect(describeDate('2026-03-11', NOW, NEW_YORK)).toBe('Wed, 11 Mar 2026 · tomorrow');
    expect(describeDate('2026-03-01', NOW, 0)).toBe('Sun, 1 Mar 2026 · 9 days ago');
  });

  test('is empty for an incomplete date', () => {
    expect(describeDate('2026-03', NOW, 0)).toBe('');
    expect(describeDate('', NOW, 0)).toBe('');
  });
});
