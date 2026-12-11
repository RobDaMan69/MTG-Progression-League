import Link from 'next/link';
import { Suspense } from 'react';
import { getMatchHistory } from '@/lib/history';
import Logo from './Logo';
import LeagueList from './LeagueList';
import MenuLinks, { type MenuItem } from './MenuLinks';
import { SkLeagueCards } from './Skeleton';

type User = { id: string; name: string; avatar: string | null } | null;

/**
 * The left side of every page, the same as on the home screen: logo (a link
 * home), player card with record, the big menu and your active leagues.
 * The record and the leagues stream in on their own, so they never hold up
 * the page.
 */
export default function MainMenu({ user }: { user: User }) {
  const items: MenuItem[] = user
    ? [
        { href: '/leagues', label: 'Leagues', hint: 'Start, join and play' },
        { href: '/packs', label: 'Packs', hint: 'Design your packs' },
        { href: '/history', label: 'History', hint: 'Decks, matches, records' },
        { href: '/customize', label: 'Customize', hint: 'Colours and art' },
      ]
    : [
        { href: '/login', label: 'Sign up', hint: 'Start or join a league' },
        { href: '/workshop', label: 'Workshop', hint: 'Try the pack designer' },
      ];

  return (
    <>
      <div className="mdlogo">
        <Link href="/" aria-label="Home">
          <Logo id="logo-gold-menu" />
        </Link>
      </div>
      {user && (
        <Suspense fallback={<PlayerCard user={user} record={null} />}>
          <PlayerCardWithRecord user={user} />
        </Suspense>
      )}
      <MenuLinks items={items} />
      {user && (
        <div className="topics">
          <div className="thead">
            Your leagues <Link href="/leagues">All · New</Link>
          </div>
          <div className="tbody">
            <Suspense fallback={<SkLeagueCards n={2} compact />}>
              <LeagueList me={user.id} active compact />
            </Suspense>
          </div>
        </div>
      )}
    </>
  );
}

type WinLoss = { wins: number; losses: number; draws: number };

async function PlayerCardWithRecord({ user }: { user: NonNullable<User> }) {
  const { total } = await getMatchHistory(user.id);
  return <PlayerCard user={user} record={total} />;
}

function PlayerCard({ user, record }: { user: NonNullable<User>; record: WinLoss | null }) {
  const played = record ? record.wins + record.losses + record.draws : 0;
  return (
    <Link href="/history" className="plcard">
      <span className="hex">{user.avatar ? <img src={user.avatar} alt="" /> : <span>{user.name[0]}</span>}</span>
      <span className="who">
        <span className="pname">{user.name}</span>
        <span className="prec">
          {record ? `${record.wins}W · ${record.losses}L${record.draws ? ` · ${record.draws}D` : ''}` : '\u00a0'}
        </span>
        <span className="pbar">
          <span style={{ width: `${played && record ? Math.round((record.wins / played) * 100) : 0}%` }} />
        </span>
      </span>
      <span className="go" aria-hidden>
        ›
      </span>
    </Link>
  );
}
