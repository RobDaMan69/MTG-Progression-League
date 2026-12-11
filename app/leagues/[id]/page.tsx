import { headers } from 'next/headers';
import { supabaseServer } from '@/lib/supabase/server';
import Link from 'next/link';
import { getLeague, getLeaguePacks, getPendingInvites, getRoundProgress } from '@/lib/leagueData';
import Avatar from '@/components/Avatar';
import StartNextRound from '@/components/StartNextRound';
import { AddTestPlayer, CancelInvite, InviteSearch } from '@/components/Invites';
import { packsForRound, settingsProblems } from '@/lib/settings';
import StartLeague from '@/components/StartLeague';
import { describeSettings } from '@/lib/describe';
import { LeagueActions, PlayerButton, InviteBox } from '@/components/LeagueControls';
import { getMatches, getStandings } from '@/lib/matches';
import Standings, { Winners } from '@/components/Standings';

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getLeaguePacks(id, !league.inSetup);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const s = league.settings;
  const short = league.players.length < s.minPlayers;
  const progress = league.inSetup ? null : await getRoundProgress(id);
  const names = new Map(league.players.map((p) => [p.id, p.name]));
  const standings = league.inSetup ? [] : await getStandings(id, names);
  const playing = league.status === 'active' && league.round?.state === 'playing';
  const openMatches = playing
    ? (await getMatches(id)).filter(
        (m) => m.round === league.round!.number && m.playerB && !m.confirmed && (m.playerA === league.me || m.playerB === league.me),
      )
    : [];
  const playoff = league.round?.kind === 'playoff';
  const craftsLeft = league.inSetup
    ? 0
    : (
        await (await supabaseServer())
          .from('crafts')
          .select('id')
          .eq('league_id', id)
          .eq('user_id', league.me)
          .eq('round', league.current_round)
          .is('card_name', null)
      ).data?.length ?? 0;
  const STATE: Record<string, string> = {
    opening: 'Opening packs',
    building: 'Building decks',
    playing: 'Playing matches',
    complete: 'Complete',
  };
  const invites = league.inSetup ? await getPendingInvites(id) : [];
  // Shown beside the Start button; the server makes the final check when it's clicked.
  const startProblems = [
    ...(packs.length ? [] : ['Choose at least one pack on the Packs tab.']),
    ...packs.filter((p) => !p.cards.length && !p.master).map((p) => `The pack “${p.name}” has no cards yet.`),
    ...(s.openingMode === 'master'
      ? (() => {
          const m = packs.find((p) => p.master);
          if (!m) return ['This league starts each round with Master Packs: add your Master Pack on the Packs tab.'];
          const out: string[] = [];
          if (packs.length < 2) out.push('Add at least one pack besides the Master Pack.');
          if (m.odds.rare.g + m.odds.mythic.g < 1) out.push('The Master Pack has to guarantee at least 1 rare or mythic (in its odds).');
          return out;
        })()
      : []),
    ...settingsProblems(s, league.players.length),
  ];

  return (
    <>
      {league.isCreator && league.inSetup && (
        <StartLeague
          leagueId={id}
          waiting={short ? [`Waiting for players: ${league.players.length} of at least ${s.minPlayers} have joined.`] : startProblems}
        />
      )}
      {league.status === 'active' && league.round?.state === 'complete' &&
        (league.isCreator ? (
          <StartNextRound leagueId={id} next={league.current_round + 1} />
        ) : (
          <section>Round {league.current_round} is done. Waiting for the league creator to start round {league.current_round + 1}.</section>
        ))}
      {league.status === 'complete' && <Winners winners={league.winners} name={(u) => names.get(u) ?? 'Player'} />}
      {league.round && league.status === 'active' && (
        <section>
          <h2>
            Round {league.round.number}
            {playoff ? ' (playoff)' : ''}: {STATE[league.round.state]}
          </h2>
          {league.round.state === 'opening' && (
            <p>
              <Link href={`/leagues/${id}/open`}>Open your packs</Link> and <Link href={`/leagues/${id}/deck`}>build your deck</Link>.
              You can start building before you’ve opened everything, and change your deck until you lock it.
            </p>
          )}
          {league.round.state === 'opening' && progress && (() => {
            const extra = (progress.get(league.me)?.allowed ?? 0) - packsForRound(s, league.round.number) - (s.openingMode === 'master' ? s.masterPacks : 0);
            return extra > 0 ? (
              <p>
                You get {extra} extra pack{extra === 1 ? '' : 's'} this round. See <Link href={`/leagues/${id}/open`}>Open packs</Link>.
              </p>
            ) : null;
          })()}
          {craftsLeft > 0 && !progress?.get(league.me)?.locked && (league.round.state === 'opening' || league.round.state === 'building') && (
            <p>
              You lost every match last round, so you can craft {craftsLeft === 1 ? 'a rare or mythic' : `${craftsLeft} rares or mythics`} from
              a pack you open this round. Go to <Link href={`/leagues/${id}/open`}>Open packs</Link>, and craft before you lock your deck.
            </p>
          )}
          {league.round.state === 'building' && (
            <p>
              <Link href={`/leagues/${id}/deck`}>Build your deck</Link>, save it, and lock it when you’re happy with it.
            </p>
          )}
          {league.round.state === 'playing' && (
            <p>
              {playoff
                ? 'Players tied for the win play each other with their latest decks. '
                : 'Everyone has locked their deck and the pairings are out. '}
              {openMatches.length ? (
                <>
                  You have {openMatches.length} match{openMatches.length === 1 ? '' : 'es'} still to report or confirm on the{' '}
                  <Link href={`/leagues/${id}/matches`}>Matches</Link> tab.
                </>
              ) : (
                <>
                  See the <Link href={`/leagues/${id}/matches`}>Matches</Link> tab. Your results are all in; the next round
                  opens once everyone’s are.
                </>
              )}{' '}
              <Link href={`/leagues/${id}/deck`}>Copy your deck list</Link> for Cockatrice or SpellTable.
            </p>
          )}
          {(league.round.state === 'opening' || league.round.state === 'building') && progress && (
            <p className="muted">
              {(() => {
                const waiting = league.players.filter((p) => !progress.get(p.id)?.locked).map((p) => p.name);
                return waiting.length
                  ? `Matches start once everyone has locked their deck. Waiting for: ${waiting.join(', ')}.`
                  : 'Everyone has locked their deck.';
              })()}
            </p>
          )}
        </section>
      )}
      {!league.inSetup && (
        <section>
          <h2>Standings</h2>
          <Standings rows={standings} names={names} me={league.me} winsToWin={s.winsToWin} winners={league.winners} />
        </section>
      )}
      <section>
        <h2>Players ({league.players.length} of up to {s.maxPlayers})</h2>
        <ul className="plain players">
          {league.players.map((p) => (
            <li key={p.id} className="person">
              <Avatar art={p.avatar} name={p.name} size={44} />
              <span>
              {p.name}
              {p.bot && <span className="chip bot">test bot</span>}
              {p.id === league.creator_id && <span className="muted"> · runs the league</span>}
              {p.id === league.me && p.id !== league.creator_id && <span className="muted"> · you</span>}
              {progress?.get(p.id) && league.round?.state === 'opening' && (
                <span className="muted">
                  {' '}
                  · opened {progress.get(p.id)!.opened} of {progress.get(p.id)!.allowed} packs
                  {progress.get(p.id)!.locked ? ' · deck locked' : progress.get(p.id)!.hasDeck ? ' · deck saved' : ''}
                </span>
              )}
              {progress?.get(p.id) && league.round?.state === 'building' && (
                <span className="muted">
                  {' '}
                  · {progress.get(p.id)!.locked ? 'deck locked' : progress.get(p.id)!.hasDeck ? 'deck saved' : 'building a deck'}
                </span>
              )}{' '}
              {league.inSetup && league.isCreator && p.id !== league.me && <PlayerButton leagueId={id} userId={p.id} label="Remove" />}
              </span>
            </li>
          ))}
          {invites.map((p) => (
            <li key={p.id} className="person">
              <span style={{ opacity: 0.55, display: 'inline-flex' }}>
                <Avatar art={p.avatar} name={p.name} size={44} />
              </span>
              <span>
                <span style={{ opacity: 0.7 }}>{p.name}</span> <span className="muted">· invited, hasn’t answered yet</span>{' '}
                {league.isCreator && <CancelInvite leagueId={id} userId={p.id} />}
              </span>
            </li>
          ))}
        </ul>
        {league.inSetup && league.isCreator && <InviteSearch leagueId={id} />}
        {league.inSetup && league.isCreator && <AddTestPlayer leagueId={id} />}
        {league.inSetup && <InviteBox leagueId={id} leagueName={league.name} code={league.invite_code} link={`${origin}/join/${league.invite_code}`} canRenew={league.isCreator} />}
      </section>
      <section>
        <h2>Rules</h2>
        <ul>
          {describeSettings(s, packs).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {league.inSetup ? (
          <p className="muted">
            {league.isCreator
              ? 'You can change these on the Settings tab until the league starts.'
              : 'The league creator can still change these until the league starts.'}
          </p>
        ) : null}
      </section>
      {(league.inSetup || league.isCreator) && (
        <LeagueActions leagueId={id} isCreator={league.isCreator} me={league.me} name={league.name} started={!league.inSetup} />
      )}
    </>
  );
}
