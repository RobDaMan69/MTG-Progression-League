import Link from 'next/link';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import JoinForm from '@/components/JoinForm';

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const db = await supabaseServer();
  const { data } = await db.rpc('league_preview', { code: decodeURIComponent(code) });
  const l = Array.isArray(data) ? data[0] : null;
  if (!l)
    return (
      <section>
        <h1>Invite not found</h1>
        <p>
          That invite link doesn’t match any league. Ask for a new one, or <Link href="/">go home</Link>.
        </p>
      </section>
    );
  const { data: me } = await db.auth.getUser();
  const { data: mine } = await db.from('league_players').select('user_id').eq('league_id', l.id).eq('user_id', me.user!.id);
  if (mine?.length) redirect(`/leagues/${l.id}`);
  const full = l.max_players != null && l.players >= l.max_players;
  return (
    <>
      <h1>Join {l.name}</h1>
      <section>
        <p>
          {l.creator_name} invited you. {l.players} player{l.players === 1 ? ' has' : 's have'} joined so far.
        </p>
        {l.status !== 'setup' ? (
          <p>This league has already started, so it can’t take new players.</p>
        ) : full ? (
          <p>This league is full.</p>
        ) : (
          <JoinForm code={decodeURIComponent(code)} />
        )}
      </section>
    </>
  );
}
