// Detects whether a query-param value looks like a date, so the popup can swap
// its text input for a native date / datetime picker when the user edits it.
// Returns the shape needed to format the picker's output back into the exact
// style the URL carried: `YYYY-MM-DD` stays date-only, an ISO datetime keeps
// its `Z` or `+hh:mm` suffix, and sub-minute precision is dropped on commit.
//
// Epoch timestamps are not detected here: a bare number is ambiguous (ids,
// counters, seconds since 1970, milliseconds since 1970) and the risk of
// silently reinterpreting one as a time is worse than a missed convenience.

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/;

export type DateInfo = { kind: 'date' } | { kind: 'datetime'; date: string; time: string; tz: string };

/** Null when the value is not a date; a non-string is not one either. */
export function parseDateValue(s: string): DateInfo | null {
  if (typeof s !== 'string') return null;
  if (DATE_ONLY.test(s)) return { kind: 'date' };
  const m = ISO_DATETIME.exec(s);
  if (m) return { kind: 'datetime', date: m[1]!, time: m[2]!, tz: m[3] || '' };
  return null;
}

/**
 * Format a picker's output back into the URL's original style.
 *   date      -> inputValue as-is ("YYYY-MM-DD")
 *   datetime  -> inputValue + the original tz suffix
 */
export function formatDateValue(info: { kind: 'date' } | { kind: 'datetime'; tz: string }, inputValue: string): string {
  if (info.kind === 'date') return inputValue;
  return inputValue + info.tz;
}
