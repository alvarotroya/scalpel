// The date / datetime popover: named ranges on the left, absolute date and
// time fields plus a calendar on the right. Each named range resolves to ONE
// datetime ("5 min ago"), not a span, so the popover works for a lone
// timestamp URL parameter.

import type { DateInfo } from '../../src/core/date-detect';
import { describeDate, formatDate, quickRanges, splitDateTime } from '../../src/core/date-ranges';
import type { Token } from '../../src/core/url-tokens';
import { icon, type IconName } from '../../src/ui/icons';
import { el } from './dom';
// Side-effect import: registers <calendar-date> and <calendar-month>.
import '../../vendor/cally/cally.js';

/** The user's offset from UTC in minutes east, as date-ranges takes it. */
const localOffset = () => -new Date().getTimezoneOffset();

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
 * string; it should finish the parent edit with a commit. `onCancel` runs on
 * Escape inside the popover; `onLeave` when focus leaves both it and `input`.
 */
export function buildDateTimePopover(
  input: HTMLInputElement,
  token: Token,
  dateInfo: DateInfo,
  onPick: () => void,
  onCancel: () => void,
  onLeave: () => void,
): HTMLDivElement {
  const popover = el('div', 'date-popover gf-pop');
  popover.dataset.testid = 'date-popover';
  const kind = dateInfo.kind;
  const ranges = quickRanges(dateInfo);
  const { date: initDate, time: initTime } = splitDateTime(token.text, kind);

  const left = el('div', 'gf-left');
  left.append(el('div', 'gf-lb', 'Quick'));
  for (const range of ranges) {
    const btn = el('button', 'gf-range', range.label);
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.value = range.value(new Date(), localOffset());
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
  popover.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  });
  popover.addEventListener('focusout', (e) => {
    const to = e.relatedTarget as Node | null;
    if (to && (popover.contains(to) || to === input)) return;
    onLeave();
  });

  const paintPreview = () => {
    const described = describeDate(dateField.value, new Date(), localOffset());
    const t = described && kind === 'datetime' && timeField?.value ? ` · ${timeField.value}` : '';
    preview.textContent = described.replace(' · ', `${t} · `);
  };
  paintPreview();

  const compose = () => {
    const d = dateField.value.trim();
    if (!d) return '';
    if (dateInfo.kind === 'date') return d;
    const t = (timeField?.value || '').trim();
    // A datetime with its time cleared is not a value yet.
    return t ? `${d}T${t}${dateInfo.tz || ''}` : '';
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
    dateField.value = formatDate(d);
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
