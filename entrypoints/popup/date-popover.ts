// The date / datetime popover: named ranges on the left, absolute date and
// time fields plus a calendar on the right. Each named range resolves to ONE
// datetime ("5 min ago"), not a span, so the popover works for a lone
// timestamp URL parameter.

import type { DateInfo } from '../../src/core/date-detect';
import type { Token } from '../../src/core/url-tokens';
import { icon, type IconName } from '../../src/ui/icons';
import { el } from './dom';
// Side-effect import: registers <calendar-date> and <calendar-month>.
import '../../vendor/cally/cally.js';

/**
 * Splits an ISO-ish string into {date, time}: `2026-07-15T13:30:00Z` ->
 * {date: '2026-07-15', time: '13:30:00'}, with time empty for a bare date.
 * The tz suffix stays on `dateInfo.tz` and is not part of either half.
 */
function splitDateTime(text: string, kind: DateInfo['kind']): { date: string; time: string } {
  if (kind === 'date') return { date: text, time: '' };
  const [date, rest] = text.split('T');
  const time = (rest || '').replace(/(Z|[+-]\d{2}:?\d{2})$/, '');
  return { date: date || '', time };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** `now` shifted so its UTC digits read as the wall clock in `tzSuffix`. */
function nowInTz(tzSuffix: string): Date {
  const now = new Date();
  if (!tzSuffix || tzSuffix === 'Z') return now;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tzSuffix);
  if (!m) return now;
  const sign = m[1] === '+' ? 1 : -1;
  const offsetMinutes = sign * (Number(m[2]) * 60 + Number(m[3]));
  return new Date(now.getTime() + offsetMinutes * 60 * 1000);
}

function formatDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function formatTime(d: Date, seconds = true): string {
  const base = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return seconds ? `${base}:${pad2(d.getUTCSeconds())}` : base;
}

interface QuickRange {
  label: string;
  value: () => string;
}

/** The named ranges down the left column, each returning the string to commit. */
function quickRangesFor(dateInfo: DateInfo): QuickRange[] {
  if (dateInfo.kind === 'date') {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const shift = (days: number) => {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() + days);
      return formatDate(d);
    };
    const startOfWeek = () => {
      const d = new Date(today);
      const dow = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() - (dow - 1));
      return formatDate(d);
    };
    const endOfMonth = () => {
      const d = new Date(today);
      d.setUTCMonth(d.getUTCMonth() + 1, 0);
      return formatDate(d);
    };
    return [
      { label: 'Today', value: () => shift(0) },
      { label: 'Yesterday', value: () => shift(-1) },
      { label: 'Tomorrow', value: () => shift(1) },
      { label: '+7 days', value: () => shift(7) },
      { label: '+30 days', value: () => shift(30) },
      { label: 'Start of week', value: startOfWeek },
      { label: 'End of month', value: endOfMonth },
    ];
  }
  // datetime: shift relative to now, emit date+time+tz.
  const tz = dateInfo.tz || '';
  const hasSeconds = /^\d{2}:\d{2}:\d{2}/.test(dateInfo.time);
  const build = (minutesBack: number | null, hour?: number, minute?: number, second?: number) => () => {
    const d = nowInTz(tz);
    if (minutesBack != null) d.setUTCMinutes(d.getUTCMinutes() - minutesBack);
    if (hour != null) d.setUTCHours(hour, minute || 0, second || 0, 0);
    return `${formatDate(d)}T${formatTime(d, hasSeconds)}${tz}`;
  };
  return [
    { label: 'Now', value: build(0) },
    { label: '5 min ago', value: build(5) },
    { label: '15 min ago', value: build(15) },
    { label: '1 hour ago', value: build(60) },
    { label: '24 hours ago', value: build(60 * 24) },
    { label: '7 days ago', value: build(60 * 24 * 7) },
    { label: '30 days ago', value: build(60 * 24 * 30) },
    { label: 'Start of day', value: build(null, 0, 0, 0) },
  ];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar arrow for Cally's `previous` / `next` slot. */
function chevron(name: IconName, label: string, slot: string): Element {
  const svg = icon(name).firstElementChild;
  if (!svg) throw new Error(`icon ${name} is empty`);
  svg.removeAttribute('aria-hidden');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('slot', slot);
  return svg;
}

/**
 * Builds the popover. `onPick` runs after `input.value` holds a commit-ready
 * string; it should finish the parent edit with a commit.
 */
export function buildDateTimePopover(
  input: HTMLInputElement,
  token: Token,
  dateInfo: DateInfo,
  onPick: () => void,
): HTMLDivElement {
  const popover = el('div', 'date-popover gf-pop');
  popover.dataset.testid = 'date-popover';
  const kind = dateInfo.kind;
  const ranges = quickRangesFor(dateInfo);
  const { date: initDate, time: initTime } = splitDateTime(token.text, kind);

  const left = el('div', 'gf-left');
  left.append(el('div', 'gf-lb', 'Quick'));
  for (const range of ranges) {
    const btn = el('button', 'gf-range', range.label);
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.value = range.value();
      onPick();
    });
    left.append(btn);
  }

  const field = (label: string, className: string, value: string, placeholder: string) => {
    const wrap = el('label', 'gf-field');
    const box = el('input', className);
    box.type = 'text';
    box.inputMode = 'numeric';
    box.autocomplete = 'off';
    box.value = value;
    box.placeholder = placeholder;
    wrap.append(el('span', 'gf-field-lb', label), box);
    return { wrap, box };
  };
  const fields = el('div', 'gf-fields');
  const date = field('Date', 'gf-date', initDate, 'YYYY-MM-DD');
  fields.append(date.wrap);
  let timeField: HTMLInputElement | null = null;
  if (kind === 'datetime') {
    const tz = dateInfo.tz ? ` · ${dateInfo.tz}` : '';
    const time = field(`Time${tz}`, 'gf-time', initTime, 'HH:MM');
    fields.append(time.wrap);
    timeField = time.box;
  }

  const cal = document.createElement('calendar-date') as HTMLElement & { value: string };
  cal.setAttribute('value', initDate);
  cal.append(chevron('chevronLeft', 'Previous', 'previous'), chevron('chevronRight', 'Next', 'next'));
  cal.append(document.createElement('calendar-month'));

  const preview = el('div', 'gf-preview');
  preview.setAttribute('aria-live', 'polite');

  const right = el('div', 'gf-right');
  right.append(el('div', 'gf-lb', 'Absolute'), fields, cal, preview);
  popover.append(left, right);

  const dateField = date.box;

  // mousedown preventDefault keeps the parent input from losing focus when the
  // user clicks anywhere in the popover (blur would finish the edit as a cancel).
  popover.addEventListener('mousedown', (e) => {
    if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault();
  });

  const paintPreview = () => {
    const d = dateField.value;
    if (!d) {
      preview.textContent = '';
      return;
    }
    const [y, m, day] = d.split('-').map(Number);
    if (!y || !m || !day) {
      preview.textContent = '';
      return;
    }
    const date = new Date(Date.UTC(y, m - 1, day));
    const wd = WEEKDAYS[date.getUTCDay()];
    const mo = MONTHS[m - 1];
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const diff = Math.round((date.getTime() - today.getTime()) / 86400000);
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
    const t = kind === 'datetime' && timeField?.value ? ` · ${timeField.value}` : '';
    preview.textContent = `${wd}, ${day} ${mo} ${y}${t} · ${rel}`;
  };
  paintPreview();

  const compose = () => {
    const d = dateField.value.trim();
    if (!d) return '';
    if (dateInfo.kind === 'date') return d;
    const t = (timeField?.value || '').trim();
    return `${d}T${t}${dateInfo.tz || ''}`;
  };
  const commitNow = () => {
    const v = compose();
    if (!v) return;
    input.value = v;
    onPick();
  };

  // focusday (keyboard or hover in the calendar) updates the Date field;
  // change (a click on a day) commits.
  cal.addEventListener('focusday', (e) => {
    const d = (e as CustomEvent<Date>).detail;
    dateField.value = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    paintPreview();
  });
  cal.addEventListener('change', (e) => {
    const picked = (e.target as HTMLElement & { value: string }).value;
    if (!picked) return;
    dateField.value = picked;
    commitNow();
  });

  // Only push a complete ISO date into the calendar; partial input while the
  // user is still typing would throw or jump to an unrelated month.
  dateField.addEventListener('input', () => {
    if (ISO_DATE.test(dateField.value)) {
      try {
        cal.value = dateField.value;
      } catch {
        // The calendar keeps its previous month.
      }
    }
    paintPreview();
  });
  dateField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitNow();
    }
  });
  if (timeField) {
    timeField.addEventListener('input', paintPreview);
    timeField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitNow();
      }
    });
  }

  return popover;
}
