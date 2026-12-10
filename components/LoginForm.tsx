'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';

export default function LoginForm({ next, error }: { next: string; error?: string }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState(error ?? '');
  const [busy, setBusy] = useState(false);
  const back = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const discord = async () => {
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: back() } });
    if (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };

  const emailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email, options: { emailRedirectTo: back() } });
    setBusy(false);
    setMsg(error ? error.message : `Check ${email} for a sign-in link. Open it in this same browser.`);
  };

  return (
    <>
      <p>
        <button onClick={discord} disabled={busy}>
          Sign in with Discord
        </button>
      </p>
      <p>or get a sign-in link by email:</p>
      <form onSubmit={emailLink}>
        <label>
          Email <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>{' '}
        <button disabled={busy}>Email me a link</button>
      </form>
      <p role="status">{msg}</p>
    </>
  );
}
