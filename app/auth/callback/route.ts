import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safeNext';

/** Discord and email sign-in links land here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = safeNext(url.searchParams.get('next'));
  if (code) {
    const db = await supabaseServer();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  const why = url.searchParams.get('error_description') || 'That sign-in link didn’t work. It may have expired, or been opened in a different browser.';
  return NextResponse.redirect(new URL('/login?error=' + encodeURIComponent(why) + '&next=' + encodeURIComponent(next), url.origin));
}
