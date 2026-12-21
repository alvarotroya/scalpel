// The floating tray: one at a time, anchored under the hovered or focused
// part. The URL text never shifts. The hover style shows icon buttons; the
// menu style shows a labelled list.

import type { Token } from '../../src/core/url-tokens';
import { type IconName, icon } from '../../src/ui/icons';
import { copyPart, copyUntilHere, deletePart, editPart, trimAfter, type ContainerId } from './actions';
import { byId, el } from './dom';
import { COPY_UNTIL_HERE, DELETABLE, isEditable, plainOf } from './parts';
import type { App } from './state';

export interface Tray {
  showFor(t: Token, anchor: HTMLElement, opts?: { x?: number }): void;
  hide(): void;
  scheduleHide(): void;
  /** Moves focus into the open tray; false when none is open. */
  enter(): boolean;
}

export function createTray(getApp: () => App): Tray {
  let node: HTMLDivElement | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancelHide = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  const hide = () => {
    cancelHide();
    node?.remove();
    node = null;
  };
  const scheduleHide = () => {
    cancelHide();
    timer = setTimeout(hide, 180);
  };

  /**
   * Under the part, or above it when below would grow the popup and above has
   * room. Centred on the mouse when its x is known, else at the part's left
   * edge; clamped inside the popup.
   */
  const position = (anchor: HTMLElement, mouseX?: number) => {
    if (!node) return;
    const app$ = byId('app');
    const appRect = app$.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    requestAnimationFrame(() => {
      if (!node) return;
      const trayHeight = node.offsetHeight;
      const trayWidth = node.offsetWidth;
      const bodyHeight = document.body.clientHeight;
      const spaceBelow = bodyHeight - (rect.bottom - appRect.top);
      const spaceAbove = rect.top - appRect.top;
      const placeAbove = trayHeight + 12 > spaceBelow && trayHeight + 12 <= spaceAbove;
      const top = placeAbove ? rect.top - appRect.top - trayHeight - 8 : rect.bottom - appRect.top + 8;
      let left = typeof mouseX === 'number' ? mouseX - appRect.left - trayWidth / 2 : rect.left - appRect.left;
      const maxLeft = app$.clientWidth - trayWidth - 8;
      left = Math.max(8, Math.min(left, maxLeft));
      node.style.top = `${Math.round(top)}px`;
      node.style.left = `${Math.round(left)}px`;
    });
  };

  const showFor = (t: Token, anchor: HTMLElement, opts: { x?: number } = {}) => {
    const app = getApp();
    const { state } = app;
    const style = state.settings.iconStyle;
    // Non-editable roles (scheme, user info, port) have no actions, so no tray.
    if (style === 'off' || !isEditable(t)) {
      hide();
      return;
    }
    cancelHide();
    if (node && node.dataset.id === t.id) {
      position(anchor, opts.x);
      return;
    }
    hide();

    // Edit replaces the part in the container the user was pointing at.
    const containerId = (anchor.closest('#url-line, #params')?.id ?? 'url-line') as ContainerId;
    const asMenu = !state.restricted && style === 'menu';
    const tray = el('div', `pt-tray${asMenu ? ' menu' : ''}`);
    node = tray;
    tray.dataset.id = t.id;
    tray.dataset.testid = 'part-tray';
    tray.dataset.container = containerId;
    tray.setAttribute('role', asMenu ? 'menu' : 'toolbar');
    // Arrow keys move between the tray's buttons; Escape returns to the part.
    tray.addEventListener('keydown', (e) => {
      const items = [...tray.querySelectorAll<HTMLElement>('button')];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === 'ArrowDown' || e.key === 'ArrowRight'
          ? (at + 1) % items.length
          : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
            ? (at - 1 + items.length) % items.length
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? items.length - 1
                : -1;
      if (next >= 0) {
        e.preventDefault();
        e.stopPropagation();
        items[next]?.focus();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        anchor.focus();
        hide();
      }
    });
    tray.addEventListener('focusout', (e) => {
      const to = e.relatedTarget as Element | null;
      if (!to || !(tray.contains(to) || to.closest('.pt'))) scheduleHide();
    });
    tray.addEventListener('mouseenter', cancelHide);
    tray.addEventListener('mouseleave', scheduleHide);

    const btn = (name: IconName, label: string, run: () => void, extra?: string) => {
      const b = el('button', `pt-btn${extra ? ` ${extra}` : ''}`);
      b.type = 'button';
      b.append(icon(name));
      b.setAttribute('aria-label', label);
      b.title = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.detail === 0 && tray.contains(document.activeElement)) anchor.focus();
        hide();
        run();
      });
      tray.append(b);
    };
    const item = (label: string, run: () => void, extra?: string) => {
      const b = el('button', `pt-menu-item${extra ? ` ${extra}` : ''}`);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.append(el('span', 'lb', label));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (e.detail === 0 && tray.contains(document.activeElement)) anchor.focus();
        hide();
        run();
      });
      tray.append(b);
    };
    const edit = () => {
      state.activeId = t.id;
      app.render();
      editPart(app, t.id, containerId);
    };

    // The roles that have a prefix to copy also have a suffix to trim.
    const canCopyUntil = COPY_UNTIL_HERE.has(t.role);
    if (state.restricted) {
      btn('copy', 'Copy', () => copyPart(app, t, 'raw'));
      if (canCopyUntil) btn('copyUntil', 'Copy URL until here', () => copyUntilHere(app, t));
    } else if (asMenu) {
      item('Copy', () => copyPart(app, t, 'raw'));
      if (plainOf(t) !== t.raw) item('Copy decoded', () => copyPart(app, t, 'decoded'));
      if (canCopyUntil) item('Copy URL until here', () => copyUntilHere(app, t));
      item('Edit', edit);
      if (canCopyUntil) item('Trim URL after here', () => trimAfter(app, t), 'danger');
      if (DELETABLE.has(t.role)) item('Delete', () => deletePart(app, t), 'danger');
    } else {
      btn('copy', 'Copy', () => copyPart(app, t, 'raw'));
      if (canCopyUntil) btn('copyUntil', 'Copy URL until here', () => copyUntilHere(app, t));
      btn('edit', 'Edit', edit);
      if (canCopyUntil) btn('cut', 'Trim URL after here', () => trimAfter(app, t), 'danger');
      if (DELETABLE.has(t.role)) btn('delete', 'Delete', () => deletePart(app, t), 'danger');
    }

    byId('app').append(tray);
    position(anchor, opts.x);
  };

  document.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (node && !node.contains(target) && !target.closest('.pt')) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && node) {
      hide();
      e.stopPropagation();
    }
  });

  const enter = () => {
    const first = node?.querySelector<HTMLElement>('button');
    if (!first) return false;
    cancelHide();
    first.focus();
    return true;
  };

  return { showFor, hide, scheduleHide, enter };
}
