/**
 * The site's own confirm box, in place of the browser's confirm() and prompt()
 * (components/AskHost.tsx, in the root layout, draws it). Resolves true when
 * the player confirms, false when they cancel.
 *
 *   if (!(await ask({ title: 'Delete “x”?', body: '…', ok: 'Delete', danger: true }))) return;
 */
export interface Ask {
  title: string;
  body?: string;
  /** The confirm button's label (default "OK"). */
  ok?: string;
  cancel?: string;
  /** A red confirm button, for things that can't be undone. */
  danger?: boolean;
  /** The player must type this exactly (ignoring case and spaces at the ends) before confirming. */
  typeToConfirm?: string;
}

type Listener = (q: Ask, done: (yes: boolean) => void) => void;
let listener: Listener | null = null;

export function onAsk(l: Listener | null) {
  listener = l;
}

export function ask(q: Ask): Promise<boolean> {
  return new Promise((resolve) => {
    if (!listener) return resolve(window.confirm([q.title, q.body].filter(Boolean).join('\n\n')));
    listener(q, resolve);
  });
}
