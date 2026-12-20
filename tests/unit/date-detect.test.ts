import assert from 'node:assert/strict';
import { test } from 'vitest';
import { formatDateValue, parseDateValue } from '../../src/core/date-detect';

test('date-only is detected', () => {
  assert.deepEqual(parseDateValue('2026-01-15'), { kind: 'date' });
});

test('ISO datetime without tz', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30'), { kind: 'datetime', date: '2026-01-15', time: '10:30', tz: '' });
});

test('ISO datetime with seconds', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30:45'), {
    kind: 'datetime',
    date: '2026-01-15',
    time: '10:30:45',
    tz: '',
  });
});

test('ISO datetime with Z', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30:00Z'), {
    kind: 'datetime',
    date: '2026-01-15',
    time: '10:30:00',
    tz: 'Z',
  });
});

test('ISO datetime with numeric offset', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30:00+01:00'), {
    kind: 'datetime',
    date: '2026-01-15',
    time: '10:30:00',
    tz: '+01:00',
  });
});

test('ISO datetime with offset, no colon', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30:00-0400'), {
    kind: 'datetime',
    date: '2026-01-15',
    time: '10:30:00',
    tz: '-0400',
  });
});

test('ISO datetime with milliseconds', () => {
  assert.deepEqual(parseDateValue('2026-01-15T10:30:00.123Z'), {
    kind: 'datetime',
    date: '2026-01-15',
    time: '10:30:00.123',
    tz: 'Z',
  });
});

test('non-dates return null', () => {
  assert.equal(parseDateValue(''), null);
  assert.equal(parseDateValue('foo'), null);
  assert.equal(parseDateValue('1700000000'), null);
  assert.equal(parseDateValue('2026'), null);
  assert.equal(parseDateValue('2026-1-1'), null);
  assert.equal(parseDateValue('15/01/2026'), null);
  assert.equal(parseDateValue('open'), null);
  assert.equal(parseDateValue(null as unknown as string), null);
  assert.equal(parseDateValue(undefined as unknown as string), null);
});

test('formatDateValue for date-only passes through', () => {
  assert.equal(formatDateValue({ kind: 'date' }, '2026-02-20'), '2026-02-20');
});

test('formatDateValue for datetime re-appends tz', () => {
  assert.equal(formatDateValue({ kind: 'datetime', tz: 'Z' }, '2026-01-15T11:45'), '2026-01-15T11:45Z');
  assert.equal(formatDateValue({ kind: 'datetime', tz: '+02:00' }, '2026-01-15T11:45:30'), '2026-01-15T11:45:30+02:00');
  assert.equal(formatDateValue({ kind: 'datetime', tz: '' }, '2026-01-15T11:45'), '2026-01-15T11:45');
});
