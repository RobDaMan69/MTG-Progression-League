import { headers } from 'next/headers';
import { myId, supabaseServer } from '@/lib/supabase/server';
import Link from 'next/link';
import { getChampion, getLeague, getLeaguePacks, getPendingInvites, getRoundProgress } from '@/lib/leagueData';
import Champion from '@/components/Champion';
import Avatar from '@/components/Avatar';
import { CancelInvite } from '@/components/Invites';
import { packsForRound, settingsProblems } from '@/lib/settings';
import StartLeague from '@/components/StartLeague';
import { PlayerButton, InviteStrip } from '@/components/LeagueControls';
import { getMatches, getStandings } from '@/lib/matches';
import Standings from '@/components/Standings';
import { lengthName } from '@/lib/describe';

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
  const L = (sub: string) => `/leagues/${id}${sub}`;
  // The lobby's three steps; the league can start once each is ready. The
  // server makes the final check when Start is pressed.
  const emptyPacks = packs.filter((p) => !p.count);
  const ruleProblems = settingsProblems(s, league.players.length);
  const steps = [
    {
      key: 'players',
      href: L(''),
      k: 'Players',
      v: `${league.players.length} / ${s.maxPlayers}`,
      ok: !short,
      s: short ? `${s.minPlayers - league.players.length} more to start` : 'Ready',
    },
    {
      key: 'packs',
      href: L('/packs'),
      k: 'Packs',
      v: packs.length ? `${packs.length} chosen` : 'None yet',
      ok: packs.length > 0 && !emptyPacks.length,
      s: !packs.length ? 'Choose the league’s packs' : emptyPacks.length ? `“${emptyPacks[0].name}” has no cards` : 'Ready',
    },
    {
      key: 'rules',
      href: L('/settings'),
      k: 'Rules',
      v: lengthName(s.winsToWin),
      ok: !ruleProblems.length,
      s: ruleProblems.length ? 'Needs a fix' : s.openingMode === 'master' ? 'Master Packs' : 'Free pick',
    },
  ];
  const startProblems = steps.filter((x) => !x.ok).map((x) => x.s);
  const host = league.players.find((p) => p.id === league.creator_id)?.name ?? 'the host';

  // The banner at the top: where the league is, and what to do next.
  let hero: { kicker: string; big: string; sub?: React.ReactNode; ctas?: React.ReactNode };
  if (league.status === 'complete') {
    const w = league.winners.map((u) => names.get(u) ?? 'Player');
    const champ = await getChampion(id);
    hero = {
      kicker: 'League complete',
      big: w.length ? `${w.join(' & ')} ${w.length > 1 ? 'share the win' : 'wins'}` : 'No winner',
      sub: `First to ${s.winsToWin} wins.`,
      ctas: champ ? <Champion leagueId={id} data={champ} me={league.me} replay /> : undefined,
    };
  } else if (league.inSetup) {
    hero = {
      kicker: 'Lobby',
      big: league.isCreator ? (startProblems.length ? 'Get the league ready' : 'Ready to start') : `Waiting for ${host}`,
      sub: league.isCreator ? undefined : 'The league starts when the host is ready.',
      ctas: league.isCreator ? <StartLeague leagueId={id} waiting={startProblems} /> : undefined,
    };
  } else if (round && round.state === 'opening') {
    const left = (mine?.allowed ?? 0) - (mine?.opened ?? 0);
    const extra = (mine?.allowed ?? 0) - packsForRound(s, round.number) - (s.openingMode === 'master' ? s.masterPacks : 0);
    hero = {
      kicker: `Round ${round.number}${playoff ? ' · playoff' : ''}`,
      big: mine?.locked ? 'Deck locked' : left > 0 ? `${left} pack${left === 1 ? '' : 's'} to open` : 'Build your deck',
      sub: [
        extra > 0 ? `Includes ${extra} bonus pack${extra === 1 ? '' : 's'}.` : '',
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

  // This round's progress, under each name on the leaderboard.
  const statusOf = (pid: string): React.ReactNode => {
    const p = progress?.get(pid);
    if (!p || !round) return null;
    if (p.locked) return <span className="tagchip ok">Locked</span>;
    if (round.state === 'opening') return p.opened < p.allowed ? `${p.opened}/${p.allowed} opened` : 'Building';
    if (round.state === 'building') return 'Building';
    return null;
  };
  const status = new Map(league.players.filter((p) => !p.bot).map((p) => [p.id, statusOf(p.id)]));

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
        {league.inSetup && (
          <div className="steps">
            {steps.map((x) => (
              <Link key={x.key} href={x.href} className={'lstep' + (x.ok ? ' ok' : '')}>
                <span className="k">{x.k}</span>
                <span className="v">{x.v}</span>
                <span className="s">{x.s}</span>
              </Link>
            ))}
          </div>
        )}
        {hero.ctas && <div className="ctas">{hero.ctas}</div>}
      </section>

      {league.inSetup ? (
        <section className="lobby">
          <h2>
            Players<span className="side">{league.players.length} / {s.maxPlayers}</span>
          </h2>
          <InviteStrip leagueId={id} leagueName={league.name} code={league.invite_code} link={`${origin}/join/${league.invite_code}`} host={league.isCreator} />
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
                </span>
                {league.isCreator && p.id !== league.me && <PlayerButton leagueId={id} userId={p.id} label="Remove" />}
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
          {!league.isCreator && (
            <div className="dangerrow">
              <PlayerButton leagueId={id} userId={league.me} label="Leave league" />
            </div>
          )}
        </section>
      ) : (
        <section>
          <h2>
            Standings<span className="side">First to {s.winsToWin}</span>
          </h2>
          <Standings
            rows={standings}
            players={league.players}
            me={league.me}
            winsToWin={s.winsToWin}
            winners={league.winners}
            status={active ? status : undefined}
          />
        </section>
      )}
    </>
  );
}
