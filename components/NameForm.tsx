'use client';
import { useState } from 'react';
import { renameMe } from '@/app/leagues/actions';

export default function NameForm({ name: initial }: { name: string }) {
  const [name, setName] = useState(initial);
  const [msg, setMsg] = useState('');
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await renameMe(name);
        setMsg(r.ok ? 'Saved.' : r.error);
      }}
    >
      <label>
        Your name, as other players see it <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
      </label>{' '}
      <button>Save</button> <span role="status">{msg}</span>
    </form>
  );
}
