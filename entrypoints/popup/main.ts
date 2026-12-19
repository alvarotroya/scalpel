// The popup: one URL bar and a row per part. Every part can be copied and
// edited; an edit navigates the tab to the new URL, nothing is staged.

import '../../src/ui/styles.css';
import { DEFAULT_SETTINGS } from '../../src/core/settings';
import { isRestrictedUrl, schemeOf } from '../../src/core/restricted';
import { buildUrl, parseUrl } from '../../src/core/url-model';
import { icon } from '../../src/ui/icons';
import { applyPopupSize, bindResizeGrip } from './resize';
import { tokenizeModel } from '../../src/core/url-tokens';
import { loadSettings, onSettingsChanged } from '../../src/browser/storage';
import { navigateTab, onTargetTabUrl, openOptionsPage, withTargetTab } from '../../src/browser/tabs';
import { applyLook } from '../../src/ui/look';
import { type ContainerId, copyPart, deletePart, editPart, markActive, runClickAction } from './actions';
import { renderBar, showEmptyState } from './bar';
import { byId } from './dom';
import { renderParams } from './params';
import { CANNOT_EDIT, DELETABLE, isEditable, parts, tokenById } from './parts';
import { type App, BROWSER, createState } from './state';
import { createToast, setNotice } from './toast';
import { createTray } from './tray';

function createApp(): App {
  const state = createState();
  const toast = createToast(byId('toast'));
  const app: App = {
    state,
    toast,
    tray: createTray(() => app),
    render(focusKey = (document.activeElement as HTMLElement | null)?.dataset?.fk) {
      if (!state.model) return;
      state.tok = tokenizeModel(state.model);
      renderBar(app);
      renderParams(app);
      if (focusKey) {
        const target = document.querySelector<HTMLElement>(`[data-fk="${CSS.escape(focusKey)}"]`);
        target?.focus({ preventScroll: true });
      }
    },
    navigate(url) {
      navigateTab(
        url,
        () => {
          // The edit is already in the model; show the URL the tab is really on.
          toast.error(CANNOT_EDIT);
          state.model = parseUrl(state.tabUrl) ?? state.model;
          app.render();
        },
        () => {
          state.tabUrl = url;
        },
      );
    },
  };
  return app;
}

/**
 * Wires part interactions on the bar or the rows. Both use the same `.pt`
 * elements and the same tray; only the bar has arrow-key navigation.
 */
function bindContainer(app: App, container: HTMLElement, { arrows }: { arrows: boolean }): void {
  const { state } = app;
  const containerId = container.id as ContainerId;
  let clickTimer: ReturnType<typeof setTimeout> | null = null;

  // A click runs the action mapped to its count (single, double, triple) in
  // the settings. Each count waits a short tick so a further click can
  // supersede it; a triple cannot be superseded, so it runs at once.
  container.addEventListener('click', (e) => {
    const part = (e.target as Element).closest<HTMLElement>('.pt');
    if (!part) return;
    const t = tokenById(state.tok, part.dataset.id);
    if (!t) return;
    state.activeId = t.id;
    if (clickTimer) {
      clearTimeout(clickTimer);
      clickTimer = null;
    }
    const cfg = state.settings.clicks;
    const detail = e.detail;
    clickTimer = setTimeout(
      () => {
        clickTimer = null;
        const action = detail >= 3 ? cfg.triple : detail === 2 ? cfg.double : cfg.single;
        runClickAction(app, action, t, containerId);
        markActive(app);
      },
      detail >= 3 ? 0 : 220,
    );
  });

  // Stop the browser's own select-word on a double click.
  container.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('.pt')) e.preventDefault();
  });

  // Hovering the text of a part shows the tray under the mouse; keyboard
  // focus shows it at the part's left edge.
  container.addEventListener('mouseover', (e) => {
    const part = (e.target as Element).closest<HTMLElement>('.pt');
    if (!part) return;
    const t = tokenById(state.tok, part.dataset.id);
    if (t) app.tray.showFor(t, part, { x: e.clientX });
  });
  container.addEventListener('mouseout', (e) => {
    const to = e.relatedTarget as Element | null;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    app.tray.scheduleHide();
  });

  // Scrolling the bar moves the parts away from the tray; hide it.
  container.addEventListener('scroll', () => app.tray.hide());

  container.addEventListener('focusin', (e) => {
    const part = (e.target as Element).closest<HTMLElement>('.pt');
    if (!part) return;
    if (part.dataset.id !== state.activeId) {
      state.activeId = part.dataset.id ?? null;
      markActive(app);
    }
    const t = tokenById(state.tok, part.dataset.id);
    if (t) app.tray.showFor(t, part);
  });
  container.addEventListener('focusout', (e) => {
    const to = e.relatedTarget as Element | null;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    app.tray.scheduleHide();
  });

  container.addEventListener('keydown', (e) => {
    // Keys act on the part that has focus. A row button, an edit box or the
    // Add row handles its own keys.
    const focused = (e.target as Element).closest<HTMLElement>('.pt');
    if (!focused) return;
    if (arrows) {
      const list = parts(state.tok);
      const at = list.findIndex((t) => t.id === state.activeId);
      const go = (index: number) => {
        const t = list[index];
        if (!t) return;
        state.activeId = t.id;
        app.render(`pt:${t.id}`);
      };
      if (e.key === 'ArrowRight' && !e.altKey) {
        e.preventDefault();
        go(Math.min(list.length - 1, at + 1));
        return;
      }
      if (e.key === 'ArrowLeft' && !e.altKey) {
        e.preventDefault();
        go(Math.max(0, at - 1));
        return;
      }
      // Down opens the way into the part's tray (Copy decoded and the rest).
      if (e.key === 'ArrowDown' && !e.altKey && app.tray.enter()) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        go(0);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        go(list.length - 1);
        return;
      }
    }
    const t = tokenById(state.tok, focused.dataset.id);
    if (!t) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (isEditable(t)) editPart(app, t.id, containerId);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      if (DELETABLE.has(t.role)) {
        e.preventDefault();
        deletePart(app, t);
      }
    } else if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      e.preventDefault();
      copyPart(app, t, 'raw');
    }
  });
}

function loadCurrentTab(app: App): void {
  const { state } = app;
  withTargetTab((tab) => {
    const notice = byId('notice');
    if (!tab?.url) {
      // A tab the extension cannot read (the browser's own pages, a store
      // page, a page still loading). Nothing to work on, not an error.
      setNotice(notice, null);
      showEmptyState('Scalpel works on web pages.\nSwitch to an http or https tab.');
      return;
    }
    state.restricted = isRestrictedUrl(tab.url, BROWSER);
    state.tabUrl = tab.url;
    state.model = parseUrl(tab.url);
    if (!state.model) {
      setNotice(notice, "Couldn't parse this URL.", 'error');
      showEmptyState(tab.url);
      return;
    }
    if (state.restricted) {
      setNotice(notice, `Extensions can't change ${schemeOf(tab.url)}: pages. Parts are still copyable.`);
    } else {
      setNotice(notice, null);
    }
    app.render();
    bindContainer(app, byId('url-line'), { arrows: true });
    bindContainer(app, byId('params'), { arrows: false });
    // The tab may land somewhere else than asked (a redirect); the next edit must start from there.
    onTargetTabUrl((url) => {
      state.tabUrl = url;
      const next = parseUrl(url);
      if (!next || state.editing || !state.model || buildUrl(state.model) === url) return;
      state.model = next;
      app.render();
    });
  });
}

function start(): void {
  const app = createApp();
  applyLook(DEFAULT_SETTINGS);
  const settingsButton = document.getElementById('open-settings');
  // An SVG, not the ⚙ character, which some systems draw as a colour emoji.
  settingsButton?.append(icon('settings'));
  settingsButton?.addEventListener('click', () => {
    if (openOptionsPage()) window.close();
  });
  bindResizeGrip(app, byId('resize-grip'));
  // `/` jumps to the query filter, when the query is long enough to have one.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const filter = document.getElementById('param-filter');
    if (!filter) return;
    e.preventDefault();
    filter.focus();
  });
  loadSettings(chrome).then((loaded) => {
    app.state.settings = loaded;
    applyPopupSize(loaded.popupSize);
    applyLook(loaded);
    loadCurrentTab(app);
  });
  // A write from the options page while the popup is open.
  onSettingsChanged(chrome, (next) => {
    app.state.settings = next;
    applyLook(next);
    applyPopupSize(next.popupSize);
    // Re-rendering would drop an open edit box; the next render picks the settings up.
    if (app.state.tok.tokens.length && !app.state.editing) app.render();
  });
}

document.addEventListener('DOMContentLoaded', start);
