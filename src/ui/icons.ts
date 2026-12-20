// Lucide icons, built as SVG elements. `currentColor` so they pick up the
// button's foreground across every theme; `width`/`height` set on the
// element in CSS so one icon fits any button size.
//
// Source: https://lucide.dev (ISC). Each path copied verbatim from the
// corresponding icon's SVG; stroke attributes set once on the <svg>.
//
// The icons are data, not markup, and `icon()` builds them with
// createElementNS: assigning markup to innerHTML is flagged by `web-ext lint`
// (UNSAFE_VAR_ASSIGNMENT) even for constant strings.

type Shape = readonly [tag: 'path' | 'rect' | 'circle', attrs: Readonly<Record<string, string>>];

/** One <svg>: its own attributes, then its shapes. */
interface Svg {
  readonly attrs: Readonly<Record<string, string>>;
  readonly shapes: readonly Shape[];
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const HIDDEN = { 'aria-hidden': 'true', focusable: 'false' } as const;

const stroked = (...shapes: Shape[]): Svg => ({
  attrs: {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...HIDDEN,
  },
  shapes,
});

const filled = (...shapes: Shape[]): Svg => ({
  attrs: { viewBox: '0 0 24 24', fill: 'currentColor', ...HIDDEN },
  shapes,
});

const path = (d: string): Shape => ['path', { d }];

const COPY = stroked(
  ['rect', { x: '9', y: '9', width: '13', height: '13', rx: '2' }],
  path('M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'),
);

const DELETE = stroked(
  path('M3 6h18'),
  path('M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6'),
  path('M10 11v6M14 11v6'),
  path('M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'),
);

const dot = (cx: string, cy: string): Shape => ['circle', { cx, cy, r: '1.5' }];

/**
 * Each icon is one <svg>, or two side by side. The styles key off the pair
 * (`.row-btn:has(svg + svg)`), so a two-part icon stays two sibling <svg>s.
 */
const ICONS = {
  copy: [COPY],
  // Copy-until-here: a tall bar-and-arrow mark (left variant: bar on the
  // left, arrow pointing left into it) alongside the plain copy icon.
  // Reads as "copy, back to the start". SVG rather than the ⇤ glyph so the
  // mark stretches the full icon height for visual weight.
  copyUntil: [stroked(path('M4 4v16'), path('M8 12h12'), path('M13 7l-5 5 5 5')), COPY],
  // Copy as JSON: the plain copy icon with a pair of braces.
  copyJson: [
    COPY,
    stroked(
      path('M8 4H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1'),
      path('M16 4h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1'),
    ),
  ],
  // Copy decoded: the plain copy icon with a "T" (Lucide "type") for readable text.
  copyDecoded: [COPY, stroked(path('M4 7V4h16v3'), path('M9 20h6'), path('M12 4v16'))],
  edit: [stroked(path('M12 20h9'), path('M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z'))],
  delete: [DELETE],
  // Trim-after-here: the plain trash icon followed by a tall bar-and-arrow
  // mark (right variant: arrow pointing right into a bar on the right).
  // Reads as "delete, onward to the end". Pairs with copyUntil's left
  // variant; same tall SVG for weight.
  cut: [DELETE, stroked(path('M20 4v16'), path('M4 12h12'), path('M11 7l5 5-5 5'))],
  plus: [stroked(path('M12 5v14M5 12h14'))],
  settings: [
    stroked(
      path(
        'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z',
      ),
      ['circle', { cx: '12', cy: '12', r: '3' }],
    ),
  ],
  chevronLeft: [stroked(path('M15 18l-6-6 6-6'))],
  chevronRight: [stroked(path('M9 18l6-6-6-6'))],
  // Lucide "calendar". Used on query values that parse as an ISO date, so
  // the user can reach the picker without opening the text edit first.
  calendar: [
    stroked(['rect', { x: '3', y: '4', width: '18', height: '18', rx: '2', ry: '2' }], path('M16 2v4M8 2v4M3 10h18')),
  ],
  // Six-dot grip for the drag handle. Fade-in on row hover; the whole row
  // becomes the drag preview once grabbed.
  grip: [filled(dot('9', '5'), dot('15', '5'), dot('9', '12'), dot('15', '12'), dot('9', '19'), dot('15', '19'))],
} as const satisfies Record<string, readonly Svg[]>;

export type IconName = keyof typeof ICONS;

function element(tag: string, attrs: Readonly<Record<string, string>>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

/** A fresh copy of the icon's <svg> element(s), ready to append. */
export function icon(name: IconName): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const svg of ICONS[name]) {
    const root = element('svg', svg.attrs);
    for (const [tag, attrs] of svg.shapes) root.append(element(tag, attrs));
    fragment.append(root);
  }
  return fragment;
}
