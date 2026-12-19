// The short message at the bottom of the popup, and the notice above the bar.

export type ToastKind = 'notice' | 'error';

export interface Toast {
  show(msg: string, kind?: ToastKind): void;
  error(msg: string): void;
  notice(msg: string): void;
}

export function createToast(node: HTMLElement): Toast {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = () => {
    clearTimeout(timer);
    node.classList.add('hidden');
    document.removeEventListener('keydown', hide, true);
  };
  const show = (msg: string, kind?: ToastKind) => {
    const error = kind === 'error';
    // An error interrupts; anything else waits its turn.
    node.setAttribute('role', error ? 'alert' : 'status');
    node.textContent = msg;
    node.classList.remove('hidden', 'notice', 'error');
    if (kind) node.classList.add(kind);
    clearTimeout(timer);
    document.removeEventListener('keydown', hide, true);
    timer = setTimeout(hide, error ? 5000 : 1800);
    // An error stays until the user types again, so the reason is there while they fix the input.
    if (error) document.addEventListener('keydown', hide, true);
  };
  return {
    show,
    error: (msg) => show(msg, 'error'),
    notice: (msg) => show(msg, 'notice'),
  };
}

/** Copies `text` and confirms with `message`, which says what was copied. */
export function copyToClipboard(text: string, toast: Toast, message = 'Copied!'): void {
  navigator.clipboard.writeText(text).then(
    () => toast.notice(message),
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
