'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onAsk, type Ask } from '@/lib/ask';

/** Draws the site's confirm box (lib/ask.ts). Lives once, in the root layout. */
export default function AskHost() {
  const [q, setQ] = useState<{ ask: Ask; done: (yes: boolean) => void } | null>(null);
  const [typed, setTyped] = useState('');
  const back = useRef<HTMLElement | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onAsk((ask, done) => {
      back.current = document.activeElement as HTMLElement | null;
      setTyped('');
      setQ({ ask, done });
    });
    return () => onAsk(null);
  }, []);

  useEffect(() => {
    if (!q) return;
    (q.ask.typeToConfirm ? inputRef.current : okRef.current)?.focus();
  }, [q]);

  if (!q || typeof document === 'undefined') return null;
  const { ask } = q;
  const matches = !ask.typeToConfirm || typed.trim().toLowerCase() === ask.typeToConfirm.trim().toLowerCase();
  const finish = (yes: boolean) => {
    q.done(yes && matches);
    setQ(null);
    back.current?.focus?.();
  };

  return createPortal(
    <div
      className="overlay ask"
      onClick={() => finish(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') finish(false);
        if (e.key === 'Tab') {
          // Keep focus inside the box.
          const els = [...(e.currentTarget.querySelectorAll<HTMLElement>('input, button:not(:disabled)'))];
          const i = els.indexOf(document.activeElement as HTMLElement);
          const next = els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length];
          next?.focus();
          e.preventDefault();
        }
      }}
    >
      <div
        className={'modal askbox' + (ask.danger ? ' danger' : '')}
        role="alertdialog"
        aria-modal
        aria-labelledby="ask-title"
        aria-describedby={ask.body ? 'ask-body' : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="ask-title">{ask.title}</h2>
        {ask.body && <p id="ask-body">{ask.body}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (matches) finish(true);
          }}
        >
          {ask.typeToConfirm && (
            <label className="asktype">
              <span>Type <strong>{ask.typeToConfirm}</strong> to confirm</span>
              <input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
            </label>
          )}
          <div className="askbtns">
            <button type="button" className="secondary" onClick={() => finish(false)}>
              {ask.cancel ?? 'Cancel'}
            </button>
            <button ref={okRef} type="submit" className={ask.danger ? 'danger' : undefined} disabled={!matches}>
              {ask.ok ?? 'OK'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
