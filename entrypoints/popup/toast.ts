// The short message at the bottom of the popup, and the notice above the bar.

export type ToastKind = 'notice' | 'error';

export interface Toast {
  show(msg: string, kind?: ToastKind): void;
  error(msg: string): void;
  notice(msg: string): void;
  /** A notice with an Undo button, kept for 5 s; `undo` runs when it is pressed. */
  withUndo(msg: string, undo: () => void): void;
}

export function createToast(node: HTMLElement): Toast {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (msg: string, kind?: ToastKind) => {
    node.textContent = msg;
    node.classList.remove('hidden', 'notice', 'error');
    if (kind) node.classList.add(kind);
    clearTimeout(timer);
    timer = setTimeout(() => node.classList.add('hidden'), 1800);
  };
  return {
    show,
    error: (msg) => show(msg, 'error'),
    notice: (msg) => show(msg, 'notice'),
    withUndo(msg, undo) {
      show(msg, 'notice');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'toast-undo';
      button.textContent = 'Undo';
      button.addEventListener('click', () => {
        clearTimeout(timer);
        node.classList.add('hidden');
        undo();
      });
      node.append(' · ', button);
      clearTimeout(timer);
      timer = setTimeout(() => node.classList.add('hidden'), 5000);
    },
  };
}

export function copyToClipboard(text: string, toast: Toast): void {
  navigator.clipboard.writeText(text).then(
    () => toast.notice('Copied!'),
    () => toast.error('Clipboard denied.'),
  );
}

/** The notice above the bar; `null` hides it. */
export function setNotice(node: HTMLElement, text: string | null, kind?: 'error'): void {
  if (!text) {
    node.classList.add('hidden');
    node.textContent = '';
    return;
  }
  node.textContent = text;
  node.classList.remove('hidden', 'error');
  if (kind === 'error') node.classList.add('error');
}
