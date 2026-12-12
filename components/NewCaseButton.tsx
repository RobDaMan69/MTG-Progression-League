'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createCase } from '@/app/packs/actions';

/** The "+" tile at the end of the cases shelf: makes an empty case and opens it, ready to fill. */
export default function NewCaseButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const router = useRouter();
  return (
    <button
      className="raw newtile"
      disabled={busy}
      title={msg || 'Make a new case'}
      onClick={async () => {
        setBusy(true);
        const r = await createCase('New case');
        if (r.ok) router.push(`/packs/cases/${r.id}`);
        else {
          setMsg(r.error);
          setBusy(false);
        }
      }}
    >
      <span className="plus" aria-hidden>
        +
      </span>
      {msg ? <span className="error">{msg}</span> : 'New case'}
    </button>
  );
}
