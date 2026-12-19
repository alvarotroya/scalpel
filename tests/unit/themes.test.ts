// Every theme keeps the URL parts apart and readable: role colours differ, and
// text on the bar's ground (`--mantle`) meets WCAG 2 contrast.

import { describe, expect, test } from 'vitest';
import { THEMES } from '../../src/core/themes';

/** WCAG 2 relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('contrast follows the WCAG definition', () => {
  expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
  expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});

describe.each(THEMES)('$label', ({ palette: p }) => {
  test('the role colours of host, segment, key, value and fragment differ', () => {
    const roles = [p.mauve, p.peach, p.blue, p.green, p.teal];
    expect(new Set(roles).size).toBe(roles.length);
  });

  test('text and role colours reach 4.5:1 on the bar', () => {
    for (const fg of [p.text, p.mauve, p.peach, p.blue, p.green, p.teal]) {
      expect(contrast(fg, p.mantle), fg).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('punctuation (muted) reaches 3:1 on the bar', () => {
    expect(contrast(p.muted, p.mantle)).toBeGreaterThanOrEqual(3);
  });

  test('toast text reaches 4.5:1 on the notice and error colours', () => {
    expect(contrast(p.base, p.green)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.base, p.red)).toBeGreaterThanOrEqual(4.5);
  });
});
