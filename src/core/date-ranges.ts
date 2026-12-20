// The date popover's arithmetic, kept pure: the clock and the local UTC offset
// come in as arguments, so tests can pin both.
//
// A value's own zone decides the wall clock it is written in: `Z` is UTC, an
// offset such as `+02:00` is that offset, and a date or a datetime with no
// zone is the user's local time.

import type { DateInfo } from './date-detect';

export interface QuickRange {
  label: string;
  /** The text to commit, for the given clock. */
  value: (now: Date, localOffsetMinutes: number) => string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * `now` shifted so that its UTC fields read the wall clock in `tz`: `Z` is
 * UTC, `+hh:mm` / `-hhmm` that offset, and anything else (no zone) the local
 * offset, given in minutes east of UTC.
 */
export function wallClock(now: Date, tz: string, localOffsetMinutes: number): Date {
  if (tz === 'Z') return new Date(now.getTime());
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  const offset = m ? (m[1] === '+' ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3])) : localOffsetMinutes;
  return new Date(now.getTime() + offset * 60_000);
}

export function formatDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function formatTime(d: Date, seconds: boolean): string {
  const base = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return seconds ? `${base}:${pad2(d.getUTCSeconds())}` : base;
}

/**
 * Splits an ISO-ish string into {date, time}: `2026-07-15T13:30:00Z` ->
 * {date: '2026-07-15', time: '13:30:00'}, with time empty for a bare date.
 * The zone suffix is not part of either half.
 */
export function splitDateTime(text: string, kind: DateInfo['kind']): { date: string; time: string } {
  if (kind === 'date') return { date: text, time: '' };
  const [date, rest] = text.split('T');
  const time = (rest || '').replace(/(Z|[+-]\d{2}:?\d{2})$/, '');
  return { date: date || '', time };
}

/** The named ranges down the popover's left column. Each resolves to ONE date or datetime. */
export function quickRanges(info: DateInfo): QuickRange[] {
  if (info.kind === 'date') {
    const day = (shift: (d: Date) => void) => (now: Date, offset: number) => {
      const d = wallClock(now, '', offset);
      d.setUTCHours(0, 0, 0, 0);
      shift(d);
      return formatDate(d);
    };
    const plus = (days: number) => day((d) => d.setUTCDate(d.getUTCDate() + days));
    return [
      { label: 'Today', value: plus(0) },
      { label: 'Yesterday', value: plus(-1) },
      { label: 'Tomorrow', value: plus(1) },
      { label: '+7 days', value: plus(7) },
      { label: '+30 days', value: plus(30) },
      { label: 'Start of week', value: day((d) => d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1))) },
      { label: 'End of month', value: day((d) => d.setUTCMonth(d.getUTCMonth() + 1, 0)) },
    ];
  }
  const { tz } = info;
  const seconds = /^\d{2}:\d{2}:\d{2}/.test(info.time);
  const at =
    (minutesBack: number, startOfDay = false) =>
    (now: Date, offset: number) => {
      const d = wallClock(now, tz, offset);
      d.setUTCMinutes(d.getUTCMinutes() - minutesBack);
      if (startOfDay) d.setUTCHours(0, 0, 0, 0);
      return `${formatDate(d)}T${formatTime(d, seconds)}${tz}`;
    };
  return [
    { label: 'Now', value: at(0) },
    { label: '5 min ago', value: at(5) },
    { label: '15 min ago', value: at(15) },
    { label: '1 hour ago', value: at(60) },
    { label: '24 hours ago', value: at(60 * 24) },
    { label: '7 days ago', value: at(60 * 24 * 7) },
    { label: '30 days ago', value: at(60 * 24 * 30) },
    { label: 'Start of day', value: at(0, true) },
  ];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A reading of a `YYYY-MM-DD` date relative to the local today: `Thu, 15 Jan
 * 2026 · in 3 days`. Empty for an incomplete date.
 */
export function describeDate(date: string, now: Date, localOffsetMinutes: number): string {
  const [y, m, day] = date.split('-').map(Number);
  if (!y || !m || !day) return '';
  const d = new Date(Date.UTC(y, m - 1, day));
  const today = wallClock(now, '', localOffsetMinutes);
  today.setUTCHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  const rel =
    diff === 0
      ? 'today'
      : diff === 1
        ? 'tomorrow'
        : diff === -1
          ? 'yesterday'
          : diff > 0
            ? `in ${diff} days`
            : `${-diff} days ago`;
  return `${WEEKDAYS[d.getUTCDay()]}, ${day} ${MONTHS[m - 1]} ${y} · ${rel}`;
}
