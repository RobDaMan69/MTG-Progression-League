import { headers } from 'next/headers';
import { myId, supabaseServer } from '@/lib/supabase/server';
import Link from 'next/link';
import { getLeague, getLeaguePacks, getPendingInvites, getRoundProgress } from '@/lib/leagueData';
import Avatar from '@/components/Avatar';
import { AddTestPlayer, CancelInvite, InviteSearch } from '@/components/Invites';
import { packsForRound, settingsProblems } from '@/lib/settings';
import StartLeague from '@/components/StartLeague';
import { LeagueActions, PlayerButton, InviteBox } from '@/components/LeagueControls';
import { getMatches, getStandings } from '@/lib/matches';
import Standings from '@/components/Standings';
import RulesTiles from '@/components/RulesTiles';

const STATES = ['opening', 'building', 'playing', 'complete'] as const;
const STATE_LABEL: Record<string, string> = { opening: 'Opening', building: 'Building', playing: 'Playing', complete: 'Complete' };

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseServer();
  const me = await myId();
  const leagueP = getLeague(id).then((l) => l!);
  // Everything this page shows, loaded at the same time as the league itself:
  // each query only needs the league's id (what doesn't apply is ignored below).
  const [league, packs, h, progressAll, standingsAll, matchesAll, craftRows, invitesAll] = await Promise.all([
    leagueP,
    getLeaguePacks(id),
    headers(),
    getRoundProgress(id),
    getStandings(id, leagueP.then((l) => new Map((l?.players ?? []).map((p) => [p.id, p.name])))),
    getMatches(id),
    db.from('crafts').select('round').eq('league_id', id).eq('user_id', me ?? '').is('card_name', null),
    getPendingInvites(id),
  ]);
  const s = league.settings;
  const short = league.players.length < s.minPlayers;
  const names = new Map(league.players.map((p) => [p.id, p.name]));
  const round = league.round;
  const active = league.status === 'active' && !!round;
  const playoff = round?.kind === 'playoff';
  const progress = league.inSetup ? null : progressAll;
  const standings = league.inSetup ? [] : standingsAll;
  const allMatches = round?.state === 'playing' && active ? matchesAll : [];
  const craftsLeft = league.inSetup ? 0 : ((craftRows.data ?? []) as any[]).filter((c) => c.round === league.current_round).length;
  const invites = league.inSetup ? invitesAll : [];
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const openMatches = allMatches.filter(
    (m) => m.round === round!.number && m.playerB && !m.confirmed && (m.playerA === league.me || m.playerB === league.me),
  );
  const mine = progress?.get(league.me);
  const waitingOn = active ? league.players.filter((p) => !p.bot && !progress?.get(p.id)?.locked).map((p) => p.name) : [];
  const art = (packs.find((p) => p.master && p.cover) ?? packs.find((p) => p.cover))?.cover?.art;
  // Shown beside the Start button; the server makes the final check when it's clicked.
  const startProblems = short
    ? [`${league.players.length} of at least ${s.minPlayers} players have joined.`]
    : [
        ...(packs.length ? [] : ['Choose at least one pack on the Packs tab.']),
        ...packs.filter((p) => !p.count).map((p) => `“${p.name}” has no cards yet.`),
        ...settingsProblems(s, league.players.length),
      ];
  const L = (sub: string) => `/leagues/${id}${sub}`;

  // The banner at the top: where the league is, and what to do next.
  let hero: { kicker: string; big: string; sub?: React.ReactNode; ctas?: React.ReactNode; list?: string[] };
  if (league.status === 'complete') {
    const w = league.winners.map((u) => names.get(u) ?? 'Player');
    hero = {
      kicker: 'League complete',
      big: w.length ? `${w.join(' & ')} ${w.length > 1 ? 'share the win' : 'wins'}` : 'No winner',
      sub: `First to ${s.winsToWin} wins.`,
    };
  } else if (league.inSetup) {
    hero = {
      kicker: 'Setting up',
      big: `${league.players.length} of ${s.maxPlayers} players`,
      sub: league.isCreator
        ? startProblems.length
          ? 'Before you can start:'
          : 'Ready when you are. Settings, players and packs lock once it starts.'
        : 'Waiting for the league creator to start the league.',
      list: league.isCreator ? startProblems : undefined,
      ctas: league.isCreator ? <StartLeague leagueId={id} waiting={startProblems} /> : undefined,
    };
  } else if (round && round.state === 'opening') {
    const left = (mine?.allowed ?? 0) - (mine?.opened ?? 0);
    const extra = (mine?.allowed ?? 0) - packsForRound(s, round.number) - (s.openingMode === 'master' ? s.masterPacks : 0);
    hero = {
      kicker: `Round ${round.number}${playoff ? ' · playoff' : ''}`,
      big: mine?.locked ? 'Deck locked' : left > 0 ? `${left} pack${left === 1 ? '' : 's'} to open` : 'Build your deck',
      sub: [
        mine ? `Opened ${mine.opened} of ${mine.allowed}${extra > 0 ? `, ${extra} bonus` : ''}.` : '',
        craftsLeft > 0 && !mine?.locked ? `${craftsLeft} craft${craftsLeft === 1 ? '' : 's'} to use before you lock.` : '',
        mine?.locked && waitingOn.length ? `Waiting for ${waitingOn.join(', ')}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      ctas: mine?.locked ? undefined : (
        <>
          {left > 0 && (
            <Link className="button big" href={L('/open')}>
              Open packs
            </Link>
          )}
          <Link className={'button big' + (left > 0 ? ' ghost' : '')} href={L('/deck')}>
            Build deck
          </Link>
        </>
      ),
    };
  } else if (round && round.state === 'building') {
    hero = {
      kicker: `Round ${round.number}${playoff ? ' · playoff' : ''}`,
      big: mine?.locked ? 'Deck locked' : 'Lock in your deck',
      sub: waitingOn.length ? `Matches start once everyone has locked. Waiting for ${waitingOn.join(', ')}.` : 'Everyone has locked.',
      ctas: mine?.locked ? undefined : (
        <Link className="button big" href={L('/deck')}>
          Build deck
        </Link>
      ),
    };
  } else if (round && round.state === 'playing') {
    hero = {
      kicker: `Round ${round.number}${playoff ? ' · playoff' : ''}`,
      big: openMatches.length ? `${openMatches.length} match${openMatches.length === 1 ? '' : 'es'} to report` : 'Results are in',
      sub: openMatches.length
        ? playoff
          ? 'The tied players play off with their latest decks.'
          : 'Play your opponents, then report or confirm each result.'
        : 'The next round opens once everyone’s results are in.',
      ctas: (
        <>
          <Link className={'button big' + (openMatches.length ? '' : ' ghost')} href={L('/matches')}>
            Matches
          </Link>
          <Link className="button big ghost" href={L('/deck')}>
            Deck list
          </Link>
        </>
      ),
    };
  } else {
    hero = {
      kicker: `Round ${league.current_round}`,
      big: 'Round complete',
      sub: league.isCreator ? `Start round ${league.current_round + 1} from the button above.` : `Waiting for round ${league.current_round + 1} to start.`,
    };
  }
  const stateAt = round ? STATES.indexOf(round.state as (typeof STATES)[number]) : -1;

  const status = (pid: string) => {
    const p = progress?.get(pid);
    if (!p || !round) return null;
    if (round.state === 'opening')
      return (
        <>
          {p.opened}/{p.allowed} opened{p.locked ? <span className="tagchip ok">Locked</span> : p.hasDeck ? <span className="tagchip">Deck saved</span> : null}
        </>
      );
    if (round.state === 'building') return p.locked ? <span className="tagchip ok">Locked</span> : p.hasDeck ? 'Deck saved' : 'Building';
    return null;
  };

  return (
    <>
      <section className="lhero">
        {art && <div className="art" style={{ backgroundImage: `url(${art})` }} aria-hidden />}
        <span className="kicker">{hero.kicker}</span>
        <div className="big">{hero.big}</div>
        {active && stateAt >= 0 && (
          <div className="track" aria-label={`Round state: ${STATE_LABEL[round!.state]}`}>
            {STATES.map((st, i) => (
              <span key={st} className={i < stateAt ? 'done' : i === stateAt ? 'now' : ''}>
                {STATE_LABEL[st]}
              </span>
            ))}
          </div>
        )}
        {hero.sub && <p className="sub">{hero.sub}</p>}
        {hero.list && hero.list.length > 0 && (
          <ul className="waiting">
            {hero.list.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {hero.ctas && <div className="ctas">{hero.ctas}</div>}
      </section>

      <div className="ovgrid">
        {!league.inSetup ? (
          <section>
            <h2>
              Standings<span className="side">First to {s.winsToWin}</span>
            </h2>
            <Standings rows={standings} players={league.players} me={league.me} winsToWin={s.winsToWin} winners={league.winners} />
          </section>
        ) : (
          <section>
            <h2>Invite</h2>
            {league.isCreator && <InviteSearch leagueId={id} />}
            <InviteBox leagueId={id} leagueName={league.name} code={league.invite_code} link={`${origin}/join/${league.invite_code}`} canRenew={league.isCreator} />
            {league.isCreator && <AddTestPlayer leagueId={id} />}
          </section>
        )}
        <section>
          <h2>
            Players<span className="side">{league.players.length} / {s.maxPlayers}</span>
          </h2>
          <ul className="roster">
            {league.players.map((p) => (
              <li key={p.id}>
                <Avatar art={p.avatar} name={p.name} size={38} />
                <span className="who">
                  <span className="nm">
                    {p.name}
                    {p.bot && <span className="tagchip">Bot</span>}
                    {p.id === league.creator_id && <span className="tagchip hl">Host</span>}
                    {p.id === league.me && p.id !== league.creator_id && <span className="tagchip hl">You</span>}
                  </span>
                  {!p.bot && status(p.id) && <span className="st">{status(p.id)}</span>}
                </span>
                {league.inSetup && league.isCreator && p.id !== league.me && <PlayerButton leagueId={id} userId={p.id} label="Remove" />}
              </li>
            ))}
            {invites.map((p) => (
              <li key={p.id} className="pending">
                <Avatar art={p.avatar} name={p.name} size={38} />
                <span className="who">
                  <span className="nm">{p.name}</span>
                  <span className="st">Invited</span>
                </span>
                {league.isCreator && <CancelInvite leagueId={id} userId={p.id} />}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2>
          Rules
          {league.inSetup && <span className="side">{league.isCreator ? 'Change them on Settings' : 'Can change until the start'}</span>}
        </h2>
        <RulesTiles settings={s} packs={packs.filter((p) => !p.master)} />
      </section>
      {(league.inSetup || league.isCreator) && (
        <LeagueActions leagueId={id} isCreator={league.isCreator} me={league.me} name={league.name} started={!league.inSetup} />
      )}
    </>
  );
}
