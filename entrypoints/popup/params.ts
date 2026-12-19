// The rows below the URL bar: host, path segments, query parameters, and the
// fragment route's segments and parameters. Each row's parts are the same
// `.pt` elements the bar uses, so copy, edit, delete and the tray all work
// the same; only the layout differs.

import { parseDateValue } from '../../src/core/date-detect';
import { trackingIndexes } from '../../src/core/tracking';
import { buildUrl, moveEntry, moveSegment } from '../../src/core/url-model';
import { decodeJwt } from '../../src/core/value-inspect';
import { ROLE_LABEL, type Role, type Token } from '../../src/core/url-tokens';
import type { ClickAction } from '../../src/core/settings';
import { type IconName, icon } from '../../src/ui/icons';
import {
  addPathSegment,
  addQueryParam,
  copyPart,
  copyUntilHere,
  deletePart,
  editPart,
  startInsert,
  stripTrackingParams,
  trimAfter,
} from './actions';
import { byId, el } from './dom';
import { COPY_UNTIL_HERE, DELETABLE, accessibleName, decoderOf, isEditable, plainOf } from './parts';
import { type App, requireModel } from './state';

/** A query this long gets a filter box above its rows. */
export const FILTER_MIN_PARAMS = 10;

type Section =
  | { label: string; kind: 'host'; scheme?: Token; userinfo?: Token; host: Token; port?: Token }
  | { label: string; kind: 'path'; role: 'seg' | 'hashseg'; add: boolean }
  | { label: string; kind: 'kv'; keyRole: 'key' | 'hashkey'; valRole: 'val' | 'hashval'; add: boolean };

export function renderParams(app: App): void {
  const { state } = app;
  const panel = byId('params');
  panel.replaceChildren();
  if (state.restricted) return;
  const model = requireModel(state);
  const tokens = state.tok.tokens;
  const find = (role: Role) => tokens.find((t) => t.role === role);

  const sections: Section[] = [];
  const host = find('host');
  if (host) {
    sections.push({
      label: 'Host',
      kind: 'host',
      scheme: find('scheme'),
      userinfo: find('userinfo'),
      host,
      port: find('port'),
    });
  }
  // Path and Query always show on an editable URL, even when empty, so the
  // Add row is in reach. Fragment sections show only when they exist: making
  // up a hash route would surprise.
  sections.push({ label: 'Path', kind: 'path', role: 'seg', add: true });
  sections.push({ label: 'Query parameters', kind: 'kv', keyRole: 'key', valRole: 'val', add: true });
  if (model.hashRoute && model.hashRoute.segments.length > 0) {
    sections.push({ label: 'Fragment path', kind: 'path', role: 'hashseg', add: false });
  }
  if (model.hashRoute && model.hashRoute.entries.length > 0) {
    sections.push({ label: 'Fragment parameters', kind: 'kv', keyRole: 'hashkey', valRole: 'hashval', add: false });
  }

  const needLabels = sections.length > 1;
  for (const sec of sections) {
    if (needLabels) panel.append(el('div', 'params-label', sec.label));
    const list = el('div', 'prow-list');
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', sec.label);
    if (sec.kind === 'host') {
      list.append(makeHostRow(app, sec.scheme, sec.userinfo, sec.host, sec.port));
      panel.append(list);
      continue;
    }
    if (sec.kind === 'path') {
      list.dataset.list = sec.role;
      tokens
        .filter((t) => t.role === sec.role)
        .forEach((s, i) => {
          if (i > 0) list.append(makeGap(app, sec.role, i));
          list.append(makePathRow(app, s, i, sec.role));
        });
      panel.append(list);
      if (sec.add) panel.append(makeAddRow('Add segment', 'add-segment', () => addPathSegment(app)));
    } else {
      if (sec.keyRole === 'key') panel.append(...queryTools(app));
      list.dataset.list = sec.keyRole;
      tokens
        .filter((t) => t.role === sec.keyRole)
        .forEach((k, i) => {
          if (i > 0) list.append(makeGap(app, sec.keyRole, i));
          const v = tokens.find((t) => t.role === sec.valRole && t.index === k.index);
          list.append(makeParamRow(app, k, v, i, sec.keyRole));
        });
      panel.append(list);
      if (sec.keyRole === 'key') applyFilter(app);
      if (sec.add) panel.append(makeAddRow('Add parameter', 'add-parameter', () => addQueryParam(app)));
    }
  }
}

/**
 * Above the query rows: "Remove tracking parameters" when the query has any,
 * and a filter box when it is long. `/` focuses the filter (see main.ts).
 */
function queryTools(app: App): HTMLElement[] {
  const model = requireModel(app.state);
  const out: HTMLElement[] = [];
  const tracking = trackingIndexes(model).length;
  if (tracking > 0) {
    const b = el('button', 'params-tool params-strip');
    b.type = 'button';
    b.dataset.testid = 'strip-tracking';
    b.append(icon('delete'), el('span', undefined, `Remove tracking parameters (${tracking})`));
    b.title = 'Delete utm_*, fbclid, gclid and other tracking parameters';
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      stripTrackingParams(app);
    });
    out.push(b);
  }
  if (model.entries.length >= FILTER_MIN_PARAMS) {
    const input = el('input', 'params-tool params-filter');
    input.type = 'search';
    input.id = 'param-filter';
    input.dataset.fk = 'param-filter';
    input.placeholder = 'Filter parameters (press /)';
    input.setAttribute('aria-label', 'Filter parameters');
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = app.state.paramFilter;
    input.addEventListener('input', () => {
      app.state.paramFilter = input.value;
      applyFilter(app);
    });
    input.addEventListener('keydown', (e) => {
      // Escape clears a filter before it does anything else.
      if (e.key === 'Escape' && input.value) {
        e.preventDefault();
        e.stopPropagation();
        input.value = '';
        app.state.paramFilter = '';
        applyFilter(app);
      }
    });
    out.push(input);
  } else {
    app.state.paramFilter = '';
  }
  return out;
}

/** Hides the query rows whose key does not contain the filter text (any case). */
function applyFilter(app: App): void {
  const list = document.querySelector<HTMLElement>('#params [data-list="key"]');
  if (!list) return;
  const q = app.state.paramFilter.trim().toLowerCase();
  for (const row of list.querySelectorAll<HTMLElement>('[data-testid="row-param"]')) {
    const key = row.dataset.key ?? '';
    row.classList.toggle('hidden', q !== '' && !key.toLowerCase().includes(q));
  }
  // An insert gap between rows that are not next to each other would mislead.
  for (const gap of list.querySelectorAll<HTMLElement>('.prow-gap')) gap.classList.toggle('hidden', q !== '');
}

/**
 * The spacer between two rows. When the pointer dwells on it for the
 * configured delay it arms: a line widens and an "Insert here" pill appears.
 * A click anywhere on the spacer inserts too; the pill stays the one
 * focusable control, so the keyboard path and tab order are unchanged.
 * `role` scopes the gap to its section; `index` is the slot a new entry
 * lands in (between row index-1 and row index).
 */
function makeGap(app: App, role: Role, index: number): HTMLDivElement {
  const g = app.state.settings.gap;
  // Inserting works for path segments and query parameters only; elsewhere
  // (a fragment route's rows) the gap is a plain spacer.
  if (role !== 'seg' && role !== 'key') {
    const spacer = el('div', 'prow-spacer');
    spacer.setAttribute('role', 'none');
    spacer.style.setProperty('--gap-size', `${g.size}px`);
    return spacer;
  }
  const gap = el('div', 'prow-gap');
  gap.setAttribute('role', 'listitem');
  gap.dataset.testid = 'insert-gap';
  gap.dataset.role = role;
  gap.dataset.index = String(index);
  gap.style.setProperty('--gap-size', `${g.size}px`);
  const pill = el('button', 'prow-gap-pill');
  pill.type = 'button';
  pill.setAttribute('aria-label', 'Insert here');
  pill.append(icon('plus'), el('span', undefined, 'Insert here'));
  gap.append(el('span', 'prow-gap-line'));
  gap.append(pill);
  let armTimer: ReturnType<typeof setTimeout> | undefined;
  gap.addEventListener('mouseenter', () => {
    clearTimeout(armTimer);
    armTimer = setTimeout(() => gap.classList.add('armed'), g.debounceMs);
  });
  gap.addEventListener('mouseleave', () => {
    clearTimeout(armTimer);
    gap.classList.remove('armed');
  });
  // The pill's click bubbles here too. A drag never ends in a click, and a
  // drop lands on a row, so reordering cannot trigger an insert.
  gap.addEventListener('click', (e) => {
    e.stopPropagation();
    clearTimeout(armTimer);
    startInsert(app, role, index);
  });
  return gap;
}

function makeAddRow(label: string, testid: string, run: () => void): HTMLDivElement {
  const item = el('div', 'prow-add-item');
  const row = el('button', 'prow prow-add');
  row.dataset.testid = testid;
  row.type = 'button';
  item.append(row);
  const plus = el('span', 'prow-add-plus');
  plus.append(icon('plus'));
  row.append(plus);
  row.append(el('span', 'prow-add-label', label));
  row.addEventListener('click', (e) => {
    e.stopPropagation();
    run();
  });
  return item;
}

function makeHostRow(app: App, scheme: Token | undefined, userinfo: Token | undefined, host: Token, port: Token | undefined) {
  const row = el('div', 'prow prow-host');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = 'row-host';
  if (scheme) row.append(el('span', 'prow-scheme', scheme.raw));
  if (userinfo) row.append(el('span', 'prow-userinfo', userinfo.raw));
  row.append(makeRowPart(app, host));
  if (port) row.append(el('span', 'prow-port', port.raw));
  row.append(rowActions(app, host));
  return row;
}

function makePathRow(app: App, s: Token, index: number, role: 'seg' | 'hashseg') {
  const row = el('div', 'prow prow-path');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = role === 'seg' ? 'row-seg' : 'row-hashseg';
  if (role === 'seg') attachDrag(app, row, 'seg', index);
  row.append(el('span', 'prow-sep', '/'));
  row.append(makeRowPart(app, s));
  row.append(rowActions(app, s));
  return row;
}

function makeParamRow(app: App, k: Token, v: Token | undefined, index: number, role: 'key' | 'hashkey') {
  const row = el('div', 'prow');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = role === 'key' ? 'row-param' : 'row-hashparam';
  row.dataset.key = k.text;
  if (role === 'key') attachDrag(app, row, 'key', index);
  row.append(makeRowPart(app, k));
  let preview: HTMLElement | null = null;
  if (v) {
    row.append(el('span', 'prow-eq', '='));
    row.append(makeRowPart(app, v));
    const dv = parseDateValue(v.text);
    if (dv) row.append(makeDateButton(app, v, dv.kind));
    // A value that decodes past what the row already shows (base64, JSON, a JWT).
    if (plainOf(v) !== v.text) {
      preview = makePreview(v);
      row.append(makeExpander(app, row, v, preview));
    }
  } else {
    row.append(el('span', 'prow-flag', 'flag'));
  }
  row.append(rowActions(app, v || k));
  if (preview) row.append(preview);
  return row;
}

/** The chevron that opens a value's decoded preview under its row. */
function makeExpander(app: App, row: HTMLElement, v: Token, preview: HTMLElement): HTMLButtonElement {
  const b = el('button', 'prow-expand');
  b.type = 'button';
  b.append(icon('chevronRight'));
  b.setAttribute('aria-label', 'Show decoded value');
  b.title = 'Show decoded value';
  b.setAttribute('aria-controls', preview.id);
  const paint = (open: boolean) => {
    b.setAttribute('aria-expanded', String(open));
    row.classList.toggle('expanded', open);
    preview.hidden = !open;
  };
  const key = `${v.role}:${v.raw}`;
  paint(app.state.expanded.has(key));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !app.state.expanded.has(key);
    if (open) app.state.expanded.add(key);
    else app.state.expanded.delete(key);
    paint(open);
  });
  return b;
}

/** Claims as a table for a JWT; otherwise the decoded text in a monospace block. */
function makePreview(v: Token): HTMLElement {
  const box = el('div', 'prow-preview');
  box.id = `preview-${v.id}`;
  box.dataset.testid = 'value-preview';
  const jwt = decodeJwt(v.raw, decoderOf(v));
  if (!jwt) {
    box.append(el('pre', 'prow-preview-text', plainOf(v)));
    return box;
  }
  const table = el('table', 'prow-claims');
  const caption = el('caption', undefined, `JWT claims${typeof jwt.header.alg === 'string' ? ` (${jwt.header.alg})` : ''}`);
  table.append(caption);
  for (const [name, value] of Object.entries(jwt.payload)) {
    const tr = table.insertRow();
    const th = el('th', undefined, name);
    th.scope = 'row';
    tr.append(th);
    let text = typeof value === 'string' ? value : JSON.stringify(value);
    // The registered time claims are seconds since the epoch; show the date too.
    if ((name === 'exp' || name === 'iat' || name === 'nbf') && typeof value === 'number' && Number.isFinite(value)) {
      const d = new Date(value * 1000);
      if (!Number.isNaN(d.getTime())) text += ` (${d.toISOString().replace('.000Z', 'Z')})`;
    }
    tr.insertCell().textContent = text;
  }
  box.append(table);
  return box;
}

function clearDropMarks(): void {
  for (const row of document.querySelectorAll('.prow.drop-before, .prow.drop-after')) {
    row.classList.remove('drop-before', 'drop-after');
  }
}

/**
 * Drag-and-drop reordering. Only the grip is draggable, so a click on the
 * row's text still edits. While dragging, the row under the pointer gets
 * `.drop-before` or `.drop-after` to show where the dragged row lands.
 */
function attachDrag(app: App, row: HTMLDivElement, kind: 'seg' | 'key', index: number): void {
  const handle = el('span', 'prow-handle');
  handle.append(icon('grip'));
  handle.setAttribute('aria-label', 'Reorder: drag, or Alt+Up and Alt+Down');
  handle.setAttribute('role', 'button');
  handle.tabIndex = 0;
  handle.dataset.fk = `drag:${kind}:${index}`;
  handle.draggable = true;
  handle.dataset.dragKind = kind;
  handle.dataset.dragIndex = String(index);
  row.dataset.rowIndex = String(index);
  row.dataset.rowKind = kind;
  handle.addEventListener('dragstart', (e) => {
    if (!e.dataTransfer) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${kind}:${index}`);
    e.dataTransfer.setDragImage(row, 20, 20);
    row.classList.add('dragging');
    document.body.dataset.dragKind = kind;
  });
  handle.addEventListener('dragend', () => {
    row.classList.remove('dragging');
    delete document.body.dataset.dragKind;
    clearDropMarks();
  });
  const isBefore = (e: DragEvent) => {
    const rect = row.getBoundingClientRect();
    return e.clientY - rect.top < rect.height / 2;
  };
  row.addEventListener('dragover', (e) => {
    if (document.body.dataset.dragKind !== kind) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    clearDropMarks();
    row.classList.add(isBefore(e) ? 'drop-before' : 'drop-after');
  });
  const move = (to: number) => {
    const model = requireModel(app.state);
    const result = kind === 'seg' ? moveSegment(model, index, to) : moveEntry(model, index, to);
    if (!result.ok) {
      app.toast.error(result.error);
      return;
    }
    app.render(`drag:${kind}:${to}`);
    app.navigate(buildUrl(model));
  };
  // The keyboard path for drag: Alt+Up / Alt+Down on anything in the row.
  row.addEventListener('keydown', (e) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || app.state.editing) return;
    const count = row.parentElement?.querySelectorAll(`.prow[data-row-kind="${kind}"]`).length ?? 0;
    const to = index + (e.key === 'ArrowUp' ? -1 : 1);
    e.preventDefault();
    e.stopPropagation();
    if (to >= 0 && to < count) move(to);
  });
  row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after'));
  row.addEventListener('drop', (e) => {
    if (document.body.dataset.dragKind !== kind) return;
    e.preventDefault();
    const raw = e.dataTransfer?.getData('text/plain') ?? '';
    const from = Number(raw.split(':')[1]);
    let to = index + (isBefore(e) ? 0 : 1);
    if (from < to) to -= 1;
    clearDropMarks();
    if (from === to || Number.isNaN(from)) return;
    const model = requireModel(app.state);
    const result = kind === 'seg' ? moveSegment(model, from, to) : moveEntry(model, from, to);
    if (!result.ok) {
      app.toast.error(result.error);
      return;
    }
    app.render();
    app.navigate(buildUrl(model));
  });
  row.prepend(handle);
}

/** The buttons at the end of every row; the same actions as the tray. */
function rowActions(app: App, t: Token): HTMLDivElement {
  const wrap = el('div', 'row-actions');
  wrap.setAttribute('role', 'toolbar');
  wrap.setAttribute('aria-label', `Actions for ${accessibleName(app.state.tok, t)}: ${t.text}`);
  // Trim and Delete sit apart from the harmless buttons, after a small gap.
  let into: HTMLElement = wrap;
  const btn = (name: IconName, label: string, run: () => void, extra?: string) => {
    const b = el('button', `row-btn${extra ? ` ${extra}` : ''}`);
    b.type = 'button';
    b.append(icon(name));
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run();
    });
    into.append(b);
  };
  // Labels are generic ("Copy", not "Copy /v2"): the row shows which part
  // the buttons act on, and the part's own aria-label names it.
  btn('copy', 'Copy', () => copyPart(app, t, 'raw'));
  if (plainOf(t) !== t.raw) btn('copyDecoded', 'Copy decoded', () => copyPart(app, t, 'decoded'));
  if (COPY_UNTIL_HERE.has(t.role)) btn('copyUntil', 'Copy URL until here', () => copyUntilHere(app, t));
  if (isEditable(t)) {
    btn('edit', 'Edit', () => {
      app.state.activeId = t.id;
      app.render();
      editPart(app, t.id, 'params');
    });
  }
  if (COPY_UNTIL_HERE.has(t.role) || DELETABLE.has(t.role)) {
    into = el('span', 'row-actions-danger');
    wrap.append(into);
  }
  if (COPY_UNTIL_HERE.has(t.role)) btn('cut', 'Trim URL after here', () => trimAfter(app, t), 'danger');
  if (DELETABLE.has(t.role)) btn('delete', 'Delete', () => deletePart(app, t), 'danger');
  return wrap;
}

/**
 * The calendar chip next to a date-valued parameter. A click on the value
 * opens the plain text editor; this chip opens the editor and the picker.
 */
function makeDateButton(app: App, t: Token, kind: 'date' | 'datetime'): HTMLButtonElement {
  const b = el('button', 'prow-datebtn');
  b.type = 'button';
  b.append(icon('calendar'));
  const label = kind === 'datetime' ? 'Pick a date & time' : 'Pick a date';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    app.state.activeId = t.id;
    editPart(app, t.id, 'params', { openPicker: true });
  });
  return b;
}

/** "Query value · click: copy · double-click: edit", from the click settings and what runClickAction does here. */
function partTitle(app: App, t: Token): string {
  const { clicks } = app.state.settings;
  const { restricted } = app.state;
  const hint = (action: ClickAction): string => {
    if (action === 'none') return '';
    if (action === 'edit' && isEditable(t) && !restricted) return 'edit';
    if (action === 'edit-full-url' && !restricted) return 'edit full URL';
    return 'copy';
  };
  const hints = ([['click', clicks.single], ['double-click', clicks.double], ['triple-click', clicks.triple]] as const)
    .map(([count, action]) => [count, hint(action)])
    .filter(([, h]) => h)
    .map(([count, h]) => `${count}: ${h}`);
  return [ROLE_LABEL[t.role], ...hints].join(' · ');
}

/** A part as a button-like span, shared by the bar and the rows. */
export function makePart(app: App, t: Token, shown: string, fk: string): HTMLSpanElement {
  const { state } = app;
  const part = el('span', `pt r-${t.role}`, shown);
  part.dataset.id = t.id;
  part.dataset.fk = fk;
  part.setAttribute('role', 'button');
  part.classList.toggle('readonly', !(isEditable(t) && !state.restricted));
  part.setAttribute('aria-label', `${accessibleName(state.tok, t)}: ${t.text}`);
  part.title = partTitle(app, t);
  if (t.id === state.activeId) part.classList.add('on');
  return part;
}

function makeRowPart(app: App, t: Token): HTMLSpanElement {
  const part = makePart(app, t, t.text, `pt:${t.id}:row`);
  part.tabIndex = -1;
  return part;
}
