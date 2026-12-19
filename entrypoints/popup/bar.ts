// The one-line URL bar and the Copy URL / Copy as JSON / Edit full URL buttons beside it.

import { isPunct } from '../../src/core/url-tokens';
import { type IconName, icon } from '../../src/ui/icons';
import { copyAsJson, copyWholeUrl, editFullUrl } from './actions';
import { byId, el } from './dom';
import { makePart } from './params';
import { parts } from './parts';
import type { App } from './state';

export function renderBar(app: App): void {
  const { state } = app;
  const line = byId('url-line');
  line.dataset.style = state.settings.iconStyle;
  line.classList.remove('empty');
  line.classList.toggle('readonly', state.restricted);
  line.replaceChildren();

  const firstPart = parts(state.tok)[0];
  for (const t of state.tok.tokens) {
    if (isPunct(t.role)) {
      line.append(el('span', `r-${t.role}`, t.raw));
      continue;
    }
    const part = makePart(app, t, t.role === 'hash' ? `#${t.text}` : t.text, `pt:${t.id}`);
    part.tabIndex = (state.activeId ? t.id === state.activeId : t === firstPart) ? 0 : -1;
    line.append(part);
  }
  renderBarActions(app);
}

/** Copy URL, Copy as JSON and Edit full URL, at a stable place next to the bar. */
function renderBarActions(app: App): void {
  const cell = byId('url-actions');
  cell.replaceChildren();
  const btn = (name: IconName, label: string, run: () => void) => {
    const b = el('button', 'row-btn');
    b.type = 'button';
    b.append(icon(name));
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run();
    });
    cell.append(b);
  };
  btn('copy', 'Copy URL', () => copyWholeUrl(app));
  btn('copyJson', 'Copy as JSON', () => copyAsJson(app));
  if (!app.state.restricted) btn('edit', 'Edit full URL', () => editFullUrl(app));
}

/** Just a message in the bar, when there is no URL to show. */
export function showEmptyState(msg: string): void {
  const line = byId('url-line');
  line.replaceChildren();
  line.classList.add('empty');
  line.classList.remove('readonly');
  line.append(document.createTextNode(msg));
}
