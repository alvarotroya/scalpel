// The resize grip in the popup's bottom-right corner. Browsers do not let the
// user drag an action popup's edge; they size it from the document. So the
// grip sets the document's width and height, the browser follows, and the size
// is saved so the popup reopens at it. A double-click goes back to the default.

import { saveSettings } from '../../src/browser/storage';
import { normalizePopupSize, type PopupSize } from '../../src/core/settings';
import type { App } from './state';

/** Applies a saved size, or the default (800 wide, as tall as the content) for null. */
export function applyPopupSize(size: PopupSize | null): void {
  const root = document.documentElement;
  root.classList.toggle('sized', size !== null);
  if (size) {
    root.style.setProperty('--popup-w', `${size.width}px`);
    root.style.setProperty('--popup-h', `${size.height}px`);
  } else {
    root.style.removeProperty('--popup-w');
    root.style.removeProperty('--popup-h');
  }
}

export function bindResizeGrip(app: App, grip: HTMLElement): void {
  const save = (popupSize: PopupSize | null) => {
    app.state.settings = { ...app.state.settings, popupSize };
    void saveSettings(chrome, app.state.settings);
  };

  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    // Screen coordinates: a popup anchored at its right edge moves its left
    // edge as it grows, which would shift client coordinates under the pointer.
    const startX = e.screenX;
    const startY = e.screenY;
    const startW = document.body.offsetWidth;
    const startH = document.body.offsetHeight;
    let size: PopupSize | null = null;
    const move = (ev: PointerEvent) => {
      size = normalizePopupSize({ width: startW + ev.screenX - startX, height: startH + ev.screenY - startY });
      applyPopupSize(size);
    };
    const end = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      if (size) save(size);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  });

  grip.addEventListener('dblclick', () => {
    applyPopupSize(null);
    save(null);
  });
}
