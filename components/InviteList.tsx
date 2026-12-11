import { supabaseServer } from '@/lib/supabase/server';
import Avatar from './Avatar';
import { AnswerInvite } from './Invites';

/** League invites waiting for the signed-in player's answer. Renders nothing if there are none. */
export default async function InviteList() {
  const db = await supabaseServer();
  const { data: invites } = await db.rpc('my_invites');
  if (!(invites ?? []).length) return null;
  return (
    <section>
      <h2>Invites</h2>
      <ul className="plain players">
        {(invites as any[]).map((i) => (
          <li key={i.league_id} className="person">
            <Avatar art={i.invited_by_art} name={i.invited_by_name ?? '?'} size={44} />
            <span style={{ flex: 1 }}>
              <strong>{i.invited_by_name}</strong> invited you to <strong>{i.league_name}</strong>
              <span className="muted">
                {' '}
                · {i.players} player{i.players === 1 ? '' : 's'} so far
              </span>
            </span>
            <span>
              <AnswerInvite leagueId={i.league_id} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
