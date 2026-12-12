'use client';
import { useEffect, useState } from 'react';

// The Supabase client is the biggest script on this page, and only needed once
// a sign-in button is pressed: it loads after the page is up, not with it.
const client = () => import('@/lib/supabase/browser').then((m) => m.supabaseBrowser());

/** Email first, then Discord and Google. Signing in the first time makes the account. */
export default function LoginForm({ next, error }: { next: string; error?: string }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState(error ?? '');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    idle(() => void import('@/lib/supabase/browser'));
  }, []);
  const back = () => `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  const oauth = async (provider: 'discord' | 'google') => {
    setBusy(true);
    const { error } = await (await client()).auth.signInWithOAuth({ provider, options: { redirectTo: back() } });
    if (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };

  const emailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await (await client()).auth.signInWithOtp({ email, options: { emailRedirectTo: back() } });
    setBusy(false);
    setSent(!error);
    setMsg(error ? emailError(error) : `Check ${email} for a sign-in link. Open it in this same browser.`);
  };

  return (
    <div className="authform">
      <form onSubmit={emailLink}>
        <label htmlFor="email">Email address</label>
        <input id="email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="authemail" disabled={busy}>
          {sent ? 'Send another link' : 'Email me a sign-in link'}
        </button>
      </form>
      {msg && (
        <p role="status" className={'authmsg' + (sent ? ' ok' : '')}>
          {msg}
        </p>
      )}
      <div className="author" aria-hidden>
        <span>or</span>
      </div>
      <button className="oauth discord" onClick={() => oauth('discord')} disabled={busy}>
        <svg viewBox="0 0 127.14 96.36" aria-hidden>
          <path
            fill="currentColor"
            d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z"
          />
        </svg>
        Sign in with Discord
      </button>
      <button className="oauth google" onClick={() => oauth('google')} disabled={busy}>
        <svg viewBox="0 0 48 48" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Sign in with Google
      </button>
    </div>
  );
}

/** Supabase's sign-in email errors, in plain words. */
function emailError(e: { message: string; status?: number; code?: string }) {
  if (e.status === 429 || /rate limit/i.test(e.message) || e.code === 'over_email_send_rate_limit')
    return 'Too many sign-in emails have been sent in the last hour. Try again later, or sign in with Discord or Google below.';
  if (/invalid/i.test(e.message)) return 'That email address doesn’t look right. Check it and try again.';
  return e.message;
}
