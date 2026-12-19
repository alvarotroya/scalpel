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
    const hadFocus = node.contains(document.activeElement);
    node.classList.add('hidden');
    if (!hadFocus || !restoreFocus) return;
    const back = returnTo && document.querySelector<HTMLElement>(`[data-fk="${CSS.escape(returnTo)}"]`);
    (back || document.querySelector<HTMLElement>('[data-fk]'))?.focus();
  };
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
    node.textContent = msg;
    node.classList.remove('hidden', 'notice', 'error');
    if (kind) node.classList.add(kind);
    ms = 1800;
    arm();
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
