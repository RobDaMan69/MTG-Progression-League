import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import JoinForm from '@/components/JoinForm';
import LoginForm from '@/components/LoginForm';
import NameForm from '@/components/NameForm';

export const metadata = { title: 'Join a league · Progression League' };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw);
  const here = `/join/${encodeURIComponent(code)}`;
  const db = await supabaseServer();
  const user = await currentUser();
  const { data, error } = await db.rpc('league_preview', { code });
  // Signed out and the database doesn't allow previews yet: sign in first.
  if (error && !user) redirect(`/login?next=${encodeURIComponent(here)}`);
  const l = Array.isArray(data) ? data[0] : null;
  if (!l)
    return (
      <section>
        <h1>Invite not found</h1>
        <p>
          That invite link doesn’t match any league. The creator may have made a new code. Ask them for the new link, or{' '}
          <Link href="/">go home</Link>.
        </p>
      </section>
    );

  if (user) {
    const { data: mine } = await db.from('league_players').select('user_id').eq('league_id', l.id).eq('user_id', user.id);
    if (mine?.length) redirect(`/leagues/${l.id}`);
  }
  const full = l.max_players != null && l.players >= l.max_players;
  const closed = l.status !== 'setup' || full;

  return (
    <>
      <h1>Join {l.name}</h1>
      <section>
        <p>
          <strong>{l.creator_name}</strong> invited you to a Magic progression league. {l.players} player
          {l.players === 1 ? ' has' : 's have'} joined so far{l.max_players ? `, out of up to ${l.max_players}` : ''}.
        </p>
        <p className="muted">
          Each round you open packs, build a deck from what you’ve pulled, play your matches wherever you like (in person,
          Cockatrice or SpellTable), and report the results here.
        </p>
        {l.status !== 'setup' ? (
          <p>This league has already started, so it can’t take new players.</p>
        ) : full ? (
          <p>This league is full.</p>
        ) : null}
      </section>
      {!closed && !user && (
        <section>
          <h2>Sign in to join</h2>
          <p>You’ll come straight back here afterwards.</p>
          <LoginForm next={here} />
        </section>
      )}
      {!closed && user && (
        <section>
          <NameForm name={user.name} />
          <JoinForm code={code} />
        </section>
      )}
    </>
  );
}
