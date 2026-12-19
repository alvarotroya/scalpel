// The short message at the bottom of the popup, and the notice above the bar.

export type ToastKind = 'notice' | 'error';

export interface Toast {
  show(msg: string, kind?: ToastKind): void;
  error(msg: string): void;
  notice(msg: string): void;
  /**
   * A notice with an Undo button, kept for 5 s while not hovered or focused;
   * `undo` runs when it is pressed. Hiding it hands focus back to the part
   * that had it.
   */
  withUndo(msg: string, undo: () => void): void;
}

export function createToast(node: HTMLElement): Toast {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ms = 1800;
  let returnTo: string | undefined;
  const hide = (restoreFocus = true) => {
    clearTimeout(timer);
    document.removeEventListener('keydown', onKey, true);
    const hadFocus = node.contains(document.activeElement);
    node.classList.add('hidden');
    if (!hadFocus || !restoreFocus) return;
    const back = returnTo && document.querySelector<HTMLElement>(`[data-fk="${CSS.escape(returnTo)}"]`);
    (back || document.querySelector<HTMLElement>('[data-fk]'))?.focus();
  };
  const onKey = () => hide();
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => hide(), ms);
  };
  node.addEventListener('mouseenter', () => clearTimeout(timer));
  node.addEventListener('focusin', () => clearTimeout(timer));
  node.addEventListener('mouseleave', () => {
    if (!node.classList.contains('hidden') && !node.contains(document.activeElement)) arm();
  });
  node.addEventListener('focusout', (e) => {
    if (node.classList.contains('hidden') || node.contains(e.relatedTarget as Node | null)) return;
    if (!node.matches(':hover')) arm();
  });
  const show = (msg: string, kind?: ToastKind) => {
    const error = kind === 'error';
    // An error interrupts; anything else waits its turn.
    node.setAttribute('role', error ? 'alert' : 'status');
    node.textContent = msg;
    node.classList.remove('hidden', 'notice', 'error');
    if (kind) node.classList.add(kind);
    document.removeEventListener('keydown', onKey, true);
    ms = error ? 5000 : 1800;
    arm();
    // An error stays until the user types again, so the reason is there while they fix the input.
    if (error) document.addEventListener('keydown', onKey, true);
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
      button.addEventListener('click', (e) => {
        hide(e.detail === 0);
        undo();
      });
      node.append(' · ', button);
      returnTo = (document.activeElement as HTMLElement | null)?.dataset?.fk;
      ms = 5000;
      arm();
    },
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
