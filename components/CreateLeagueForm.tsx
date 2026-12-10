'use client';
import { useState } from 'react';
import { createLeague } from '@/app/leagues/actions';

export default function CreateLeagueForm() {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg('');
        const r = await createLeague(name); // redirects on success
        if (r && !r.ok) setMsg(r.error);
        setBusy(false);
      }}
    >
      <label>
        Name <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Friday night league" />
      </label>{' '}
      <button disabled={busy}>Create league</button>
      <p role="status" className="error">
        {msg}
      </p>
    </form>
  );
}
