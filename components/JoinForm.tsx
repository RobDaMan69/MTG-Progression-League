'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { joinLeague } from '@/app/leagues/actions';

export default function JoinForm({ code: fixed }: { code?: string }) {
  const [code, setCode] = useState(fixed ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await joinLeague(code);
    if (r.ok) router.push(`/leagues/${r.id}`);
    else {
      setMsg(r.error);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={join}>
      {!fixed && (
        <label>
          Invite code{' '}
          <input value={code} onChange={(e) => setCode(e.target.value)} required maxLength={20} autoCapitalize="characters" />
        </label>
      )}{' '}
      <button disabled={busy}>Join league</button>
      <p role="status" className="error">
        {msg}
      </p>
    </form>
  );
}
