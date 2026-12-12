'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createCase } from '@/app/packs/actions';

/** Makes an empty case and opens it, ready to fill. */
export default function NewCaseButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const router = useRouter();
  return (
    <p>
      <button
        disabled={busy}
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
        New case
      </button>{' '}
      <span className="muted" role="status">
        {msg}
      </span>
    </p>
  );
}
