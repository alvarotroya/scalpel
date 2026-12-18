// The rows below the URL bar: host, path segments, query parameters, and the
// fragment route's segments and parameters. Each row's parts are the same
// `.pt` elements the bar uses, so copy, edit, delete and the tray all work
// the same; only the layout differs.

import { parseDateValue } from '../../src/core/date-detect';
import { buildUrl, moveEntry, moveSegment } from '../../src/core/url-model';
import { ROLE_LABEL, type Role, type Token } from '../../src/core/url-tokens';
import { type IconName, icon } from '../../src/ui/icons';
import {
  addPathSegment,
  addQueryParam,
  copyPart,
  copyUntilHere,
  deletePart,
  editPart,
  startInsert,
  trimAfter,
} from './actions';
import { byId, el } from './dom';
import { COPY_UNTIL_HERE, DELETABLE, accessibleName, isEditable, plainOf } from './parts';
import { type App, requireModel } from './state';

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
    if (sec.kind === 'host') {
      panel.append(makeHostRow(app, sec.scheme, sec.userinfo, sec.host, sec.port));
      continue;
    }
    const list = el('div', 'prow-list');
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
      list.dataset.list = sec.keyRole;
      tokens
        .filter((t) => t.role === sec.keyRole)
        .forEach((k, i) => {
          if (i > 0) list.append(makeGap(app, sec.keyRole, i));
          const v = tokens.find((t) => t.role === sec.valRole && t.index === k.index);
          list.append(makeParamRow(app, k, v, i, sec.keyRole));
        });
      panel.append(list);
      if (sec.add) panel.append(makeAddRow('Add parameter', 'add-parameter', () => addQueryParam(app)));
    }
  }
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
    spacer.style.setProperty('--gap-size', `${g.size}px`);
    return spacer;
  }
  const gap = el('div', 'prow-gap');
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

// The list item wraps the button so the control keeps its button role.
function makeAddRow(label: string, testid: string, run: () => void): HTMLDivElement {
  const item = el('div', 'prow-add-item');
  item.setAttribute('role', 'listitem');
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
  if (role === 'key') attachDrag(app, row, 'key', index);
  row.append(makeRowPart(app, k));
  if (v) {
    row.append(el('span', 'prow-eq', '='));
    row.append(makeRowPart(app, v));
    const dv = parseDateValue(v.text);
    if (dv) row.append(makeDateButton(app, v, dv.kind));
  } else {
    row.append(el('span', 'prow-flag', 'flag'));
  }
  row.append(rowActions(app, v || k));
  return row;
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
  handle.setAttribute('aria-label', 'Drag to reorder');
  handle.setAttribute('role', 'button');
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
    wrap.append(b);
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

/** A part as a button-like span, shared by the bar and the rows. */
export function makePart(app: App, t: Token, shown: string, fk: string): HTMLSpanElement {
  const { state } = app;
  const part = el('span', `pt r-${t.role}`, shown);
  part.dataset.id = t.id;
  part.dataset.fk = fk;
  part.setAttribute('role', 'button');
  part.classList.toggle('readonly', !(isEditable(t) && !state.restricted));
  part.setAttribute('aria-label', `${accessibleName(state.tok, t)}: ${t.text}`);
  part.title = ROLE_LABEL[t.role];
  if (t.id === state.activeId) part.classList.add('on');
  return part;
}

function makeRowPart(app: App, t: Token): HTMLSpanElement {
  const part = makePart(app, t, t.text, `pt:${t.id}:row`);
  part.tabIndex = -1;
  return part;
}
