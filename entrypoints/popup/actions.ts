// What the user can do to a part: copy, edit, delete, insert, trim, and edit
// the whole URL. Every write navigates the tab; nothing is staged.

import { parseDateValue } from '../../src/core/date-detect';
import { decideEditOutcome } from '../../src/core/edit-flow';
import {
  addEntry,
  addSegment,
  buildUrl,
  deleteEntry,
  deleteHashEntry,
  deleteHashSegment,
  deleteSegment,
  type EditResult,
  insertEntry,
  insertHashEntry,
  insertHashSegment,
  insertSegment,
  parseUrl,
  setHash,
  setHashKey,
  setHashSegment,
  setHashValue,
  setHost,
  setKey,
  setSegment,
  setValue,
  toJson,
  type UrlModel,
} from '../../src/core/url-model';
import { isRestrictedUrl, schemeOf } from '../../src/core/restricted';
import type { ClickAction } from '../../src/core/settings';
import { stripTracking } from '../../src/core/tracking';
import { isPunct, type Role, type Token } from '../../src/core/url-tokens';
import { buildDateTimePopover } from './date-popover';
import { byId, el, flash } from './dom';
import { CANNOT_EDIT, DELETABLE, accessibleName, isEditable, keyOf, plainOf, tokenById } from './parts';
import { type App, BROWSER, type Fresh, followTab, requireModel } from './state';
import { copyToClipboard } from './toast';

export type ContainerId = 'url-line' | 'params';

type IndexEdit = (model: UrlModel, index: number, text: string) => EditResult;

/** The edit behind each editable role. Host and fragment take no index. */
const SET: Partial<Record<Role, IndexEdit>> = {
  host: (m, _i, text) => setHost(m, text),
  seg: setSegment,
  key: setKey,
  val: setValue,
  hash: (m, _i, text) => setHash(m, text),
  hashseg: setHashSegment,
  hashkey: setHashKey,
  hashval: setHashValue,
};

/** Deleting a value deletes its whole parameter. */
const DELETE: Partial<Record<Role, (model: UrlModel, index: number) => EditResult>> = {
  seg: deleteSegment,
  key: deleteEntry,
  val: deleteEntry,
  hashseg: deleteHashSegment,
  hashkey: deleteHashEntry,
  hashval: deleteHashEntry,
};

export type InsertRole = Fresh['kind'];

const INSERT: Record<InsertRole, (model: UrlModel, index: number, placeholder: string) => EditResult> = {
  seg: insertSegment,
  key: (m, i, key) => insertEntry(m, i, key, ''),
  hashseg: insertHashSegment,
  hashkey: (m, i, key) => insertHashEntry(m, i, key, ''),
};

function flashPart(id: string): void {
  for (const node of document.querySelectorAll(`.pt[data-id="${CSS.escape(id)}"]`)) flash(node);
}

/** Shown when a changed edit box loses focus: blur cancels, only Enter commits. */
const DISCARDED = 'Edit discarded. Enter applies.';

export function copyPart(app: App, t: Token | null, mode: 'raw' | 'decoded' = 'raw'): void {
  if (!t) return;
  copyToClipboard(
    mode === 'decoded' ? plainOf(t) : t.raw,
    app.toast,
    mode === 'decoded' ? 'Copied decoded value' : 'Copied!',
  );
  flashPart(t.id);
}

/**
 * Copies the URL up to the end of this part. Offsets are in characters, so
 * the copied prefix is the URL's own bytes, not re-encoded. Every part in the
 * copied range flashes, so the user sees the whole prefix.
 */
export function copyUntilHere(app: App, t: Token | null): void {
  if (!t) return;
  const { tok } = app.state;
  const label = [...tok.text.slice(Math.max(0, t.start - 1), t.end)];
  const shown = label.length > 40 ? `${label.slice(0, 39).join('')}…` : label.join('');
  copyToClipboard(tok.text.slice(0, t.end), app.toast, `Copied URL up to ${shown}`);
  for (const x of tok.tokens) {
    if (!isPunct(x.role) && x.end <= t.end) flashPart(x.id);
  }
}

export function copyWholeUrl(app: App): void {
  copyToClipboard(buildUrl(requireModel(app.state)), app.toast, 'Copied URL');
  flash(byId('url-line'));
}

/** The URL as JSON (path array, query map, and the fragment route's own). */
export function copyAsJson(app: App): void {
  copyToClipboard(JSON.stringify(toJson(requireModel(app.state)), null, 2), app.toast, 'Copied URL as JSON');
  flash(byId('url-line'));
}

/** Deletes every tracking parameter (utm_*, fbclid, ...) and navigates once. */
export function stripTrackingParams(app: App): void {
  const { state } = app;
  if (state.restricted) {
    app.toast.error(CANNOT_EDIT);
    return;
  }
  if (state.editing) state.editing.finish(false);
  const model = requireModel(state);
  const result = stripTracking(model);
  if (!result.ok) {
    app.toast.error(result.error);
    return;
  }
  state.activeId = null;
  app.render();
  app.navigate(buildUrl(model));
}

export function markActive(app: App): void {
  for (const node of document.querySelectorAll<HTMLElement>('.pt')) {
    node.classList.toggle('on', node.dataset.id === app.state.activeId);
  }
  // One tab stop for the bar (roving tabindex); a row's copy of the part is not one.
  for (const node of document.querySelectorAll<HTMLElement>('#url-line .pt')) {
    node.tabIndex = node.dataset.id === app.state.activeId ? 0 : -1;
  }
}

function commitEdit(app: App, t: Token, text: string): EditResult & { changed?: boolean } {
  if (text === t.text) return { ok: true, changed: false };
  const model = requireModel(app.state);
  const edit = SET[t.role];
  // A missing index is out of range, never silently part 0.
  const result: EditResult = edit
    ? edit(model, t.index ?? -1, text)
    : { ok: false, error: `Cannot edit ${accessibleName(app.state.tok, t)}.` };
  if (!result.ok) {
    app.toast.error(result.error);
    return result;
  }
  return { ok: true, changed: true };
}

/**
 * Types over a part: its span becomes an input with the text selected. Enter
 * navigates to the new URL, Escape cancels, blur cancels too.
 *
 * Date and datetime values edit as text, so the raw string stays readable;
 * `openPicker` (the calendar chip) also opens the date popover, whose pick
 * commits. `containerId` says which container (bar or rows) owns the part,
 * so the row the user clicked becomes the input.
 */
export function editPart(
  app: App,
  id: string,
  containerId: ContainerId = 'url-line',
  opts: { openPicker?: boolean } = {},
): void {
  const { state } = app;
  if (state.restricted) {
    app.toast.error(CANNOT_EDIT);
    return;
  }
  const t = tokenById(state.tok, id);
  if (!t || !isEditable(t)) return;
  if (state.editing) state.editing.finish(true);

  const container = document.getElementById(containerId) || byId('url-line');
  const host =
    container.querySelector<HTMLElement>(`.pt[data-id="${CSS.escape(id)}"]`) ||
    byId('url-line').querySelector<HTMLElement>(`.pt[data-id="${CSS.escape(id)}"]`);
  if (!host) return;

  const dateInfo = t.role === 'val' || t.role === 'hashval' ? parseDateValue(t.text) : null;
  const input = el('input', 'type-over');
  input.type = 'text';
  if (dateInfo) {
    input.value = t.text;
    input.size = Math.max(dateInfo.kind === 'date' ? 10 : 19, t.text.length + 1);
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
  } else {
    input.value = t.role === 'hash' ? `#${t.text}` : t.text;
    input.size = Math.max(4, Math.min(80, input.value.length + 1));
  }
  // What the user starts from (a fragment shows its `#`); Enter on it unchanged is a no-op.
  // With "Keep editing after Enter" each commit becomes the new starting point.
  let initialText = input.value;
  input.setAttribute('aria-label', `Edit ${accessibleName(state.tok, t)}`);
  if (host.dataset.fk) input.dataset.fk = host.dataset.fk;
  host.replaceWith(input);
  input.focus();
  input.select();

  let popover: HTMLDivElement | null = null;
  const closePopover = (): string | undefined => {
    const fk = popover?.contains(document.activeElement) ? input.dataset.fk : undefined;
    popover?.remove();
    popover = null;
    return fk;
  };

  let done = false;
  const finish = (go: boolean) => {
    // Enter fires keydown and then blur on the same input; run once.
    if (done) return;
    // An Add-row placeholder left unedited counts as cancel, not commit.
    const fresh = state.editing?.fresh;
    const unchangedPlaceholder = !!fresh && input.value === fresh.placeholder;
    const outcome = decideEditOutcome({
      go: go && !unchangedPlaceholder,
      initialText,
      inputText: input.value,
      dateInfo,
      pickerOpen: !!popover,
    });
    if (outcome.kind === 'keep-open') {
      // A cleared picker returned '', which would commit as `key=`. Stay in
      // edit mode and let the user press Escape instead.
      input.focus();
      return;
    }
    if (outcome.kind === 'cancel' || outcome.kind === 'noop') {
      done = true;
      state.editing = null;
      if (fresh) DELETE[fresh.kind]?.(requireModel(state), fresh.index);
      followTab(state);
      app.render(closePopover());
      return;
    }
    const result = commitEdit(app, { ...t, text: initialText }, outcome.text);
    if (!result.ok) {
      // The error toast has fired; keep the input open with the text selected.
      input.select();
      return;
    }
    if (state.settings.keepEditing && !popover) {
      // Navigate, but leave the input open on the committed value. No re-render:
      // it would replace the input. The next Escape or blur redraws the rows.
      initialText = outcome.text;
      if (state.editing) state.editing.fresh = undefined;
      input.select();
      app.navigate(buildUrl(requireModel(state)));
      return;
    }
    done = true;
    state.editing = null;
    // Dispose of the input before navigating, or a second Enter in it is silent.
    app.render(closePopover());
    app.navigate(buildUrl(requireModel(state)));
  };
  state.editing = { finish };
  const leave = () => {
    if (!done && input.value !== initialText) app.toast.notice(DISCARDED);
    finish(false);
  };

  if (dateInfo && opts.openPicker) {
    const pop = buildDateTimePopover(
      input,
      t,
      dateInfo,
      () => finish(true),
      () => finish(false),
      leave,
    );
    popover = pop;
    const app$ = byId('app');
    app$.append(pop);
    const anchor = input.getBoundingClientRect();
    const appRect = app$.getBoundingClientRect();
    pop.style.left = `${Math.round(anchor.left - appRect.left)}px`;
    // Above the input when there is room for it there and not below.
    requestAnimationFrame(() => {
      if (!popover) return;
      const popH = pop.offsetHeight;
      const bodyH = document.body.clientHeight;
      const spaceBelow = bodyH - (anchor.bottom - appRect.top);
      const spaceAbove = anchor.top - appRect.top;
      const above = popH + 12 > spaceBelow && popH + 12 <= spaceAbove;
      const top = above ? anchor.top - appRect.top - popH - 6 : anchor.bottom - appRect.top + 6;
      pop.style.top = `${Math.round(top)}px`;
    });
  }

  input.addEventListener('blur', (e) => {
    if (popover && e.relatedTarget instanceof Node && popover.contains(e.relatedTarget)) return;
    leave();
  });
  input.addEventListener('input', () => {
    input.size = Math.max(4, Math.min(80, input.value.length + 1));
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    // Tab moves into the open date picker instead of past it and out of the edit.
    if (e.key === 'Tab' && !e.shiftKey && popover) {
      const first = popover.querySelector<HTMLElement>('button, input, select, [tabindex]');
      if (first) {
        e.preventDefault();
        first.focus();
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
}

/**
 * Replaces the URL bar with one input holding the whole URL; Enter navigates
 * to it, Escape cancels.
 */
export function editFullUrl(app: App): void {
  const { state } = app;
  if (state.restricted) {
    app.toast.error(CANNOT_EDIT);
    return;
  }
  if (state.editing) state.editing.finish(true);
  const line = byId('url-line');
  const input = el('input', 'type-over full-url-input');
  input.type = 'text';
  input.value = state.tok.text;
  input.setAttribute('aria-label', 'Edit full URL');
  line.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (go: boolean) => {
    if (done) return;
    done = true;
    state.editing = null;
    const next = input.value.trim();
    if (!go || next === '' || next === state.tok.text) {
      followTab(state);
      app.render();
      return;
    }
    const refuse = (message: string) => {
      app.toast.error(message);
      done = false;
      state.editing = { finish };
      input.select();
    };
    const parsed = parseUrl(next);
    if (!parsed) {
      refuse('Not a valid URL.');
      return;
    }
    if (isRestrictedUrl(parsed.href, BROWSER)) {
      refuse(`Extensions can't open ${schemeOf(parsed.href)}: pages.`);
      return;
    }
    state.model = parsed;
    state.activeId = null;
    app.render();
    app.navigate(buildUrl(parsed));
  };
  state.editing = { finish };
  input.addEventListener('blur', () => {
    if (!done && input.value.trim() !== state.tok.text) app.toast.notice(DISCARDED);
    finish(false);
  });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
}

/** Keeps the URL through the end of this part and drops the rest. */
export function trimAfter(app: App, t: Token | null): void {
  const { state } = app;
  if (state.restricted) {
    app.toast.error(CANNOT_EDIT);
    return;
  }
  if (!t || t.role === 'host' || t.role === 'scheme' || t.role === 'userinfo' || t.role === 'port') return;
  const next = parseUrl(state.tok.text.slice(0, t.end));
  if (!next) {
    app.toast.error('Cannot trim here.');
    return;
  }
  const before = state.tok.text;
  state.model = next;
  state.activeId = null;
  app.render();
  app.navigate(buildUrl(next));
  offerUndo(app, `Trimmed after ${t.raw}`, before);
}

/**
 * Toasts `msg` with an Undo that takes the tab back to `before`, as long as
 * the bar still shows the URL this action left.
 */
function offerUndo(app: App, msg: string, before: string): void {
  const after = app.state.tok.text;
  app.toast.withUndo(msg, () => {
    if (app.state.tok.text !== after) return;
    const prev = parseUrl(before);
    if (!prev) return;
    app.state.model = prev;
    app.state.activeId = null;
    app.render();
    app.navigate(before);
  });
}

export function deletePart(app: App, t: Token): void {
  const { state } = app;
  if (state.restricted) {
    app.toast.error(CANNOT_EDIT);
    return;
  }
  if (!DELETABLE.has(t.role)) return;
  const model = requireModel(state);
  const before = buildUrl(model);
  // A parameter is named by its key, whichever of its parts was deleted.
  const named =
    t.role === 'val' || t.role === 'hashval'
      ? (keyOf(state.tok, t.role === 'val' ? 'key' : 'hashkey', t.index)?.text ?? t.text)
      : t.text;
  const result = DELETE[t.role]?.(model, t.index ?? -1) ?? {
    ok: false,
    error: `Cannot delete ${accessibleName(state.tok, t)}.`,
  };
  if (!result.ok) {
    app.toast.error(result.error);
    return;
  }
  // Re-render now: the popup does not watch the tab, so without this the
  // deleted row would stay until the popup is reopened.
  const barParts = () => [...document.querySelectorAll<HTMLElement>('#url-line .pt')];
  const focusedAt = barParts().indexOf(document.activeElement as HTMLElement);
  state.activeId = null;
  app.render();
  // Deleting the last part leaves no part under the old focus key; keep the
  // keyboard user in the bar on the part that took its place.
  if (focusedAt !== -1 && !document.activeElement?.closest('.pt')) {
    const parts = barParts();
    parts[Math.min(focusedAt, parts.length - 1)]?.focus();
  }
  app.navigate(buildUrl(model));
  offerUndo(app, `Deleted ${named}`, before);
}

/** Opens the editor on a just-added placeholder part, marked fresh so cancel drops it. */
function editFresh(app: App, t: Token | undefined, fresh: Fresh) {
  if (!t) return;
  app.state.activeId = t.id;
  editPart(app, t.id, 'params');
  if (app.state.editing) app.state.editing.fresh = fresh;
}

/** Inserts a placeholder segment or parameter at `index` and edits it. */
export function startInsert(app: App, role: InsertRole, index: number): void {
  if (app.state.restricted) return;
  const model = requireModel(app.state);
  const placeholder = role === 'seg' || role === 'hashseg' ? 'new' : 'key';
  const result = INSERT[role](model, index, placeholder);
  if (!result.ok) {
    app.toast.error(result.error);
    return;
  }
  if (role === 'key') app.state.paramFilter = '';
  app.render();
  const inserted = app.state.tok.tokens.filter((t) => t.role === role)[index];
  editFresh(app, inserted, { kind: role, index, placeholder });
}

/**
 * Add flows are two-step: the tab stays as it is until the user commits the
 * typed-over placeholder. Cancelling drops the pending row.
 */
export function addPathSegment(app: App): void {
  if (app.state.restricted) return;
  const model = requireModel(app.state);
  const result = addSegment(model, 'new');
  if (!result.ok) {
    app.toast.error(result.error);
    return;
  }
  app.render();
  const segs = app.state.tok.tokens.filter((x) => x.role === 'seg');
  editFresh(app, segs[segs.length - 1], { kind: 'seg', index: model.segments.length - 1, placeholder: 'new' });
}

export function addQueryParam(app: App): void {
  if (app.state.restricted) return;
  const model = requireModel(app.state);
  const result = addEntry(model, 'key', '');
  if (!result.ok) {
    app.toast.error(result.error);
    return;
  }
  app.state.paramFilter = '';
  app.render();
  const keys = app.state.tok.tokens.filter((x) => x.role === 'key');
  editFresh(app, keys[keys.length - 1], { kind: 'key', index: model.entries.length - 1, placeholder: 'key' });
}

/** Runs the action a click is mapped to in the settings. */
export function runClickAction(app: App, action: ClickAction, t: Token, containerId: ContainerId): void {
  if (action === 'none') return;
  if (action === 'copy') {
    copyPart(app, t, 'raw');
    markActive(app);
    return;
  }
  if (action === 'edit') {
    if (!isEditable(t) || app.state.restricted) {
      copyPart(app, t, 'raw');
      return;
    }
    editPart(app, t.id, containerId);
    return;
  }
  if (action === 'edit-full-url') {
    if (app.state.restricted) {
      copyPart(app, t, 'raw');
      return;
    }
    editFullUrl(app);
  }
}
