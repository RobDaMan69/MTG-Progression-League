'use client';
import { usePathname } from 'next/navigation';
import RewardStrip from './RewardStrip';
import type { Rewards } from './RoundAnnouncer';

/** On the league overview, while packs are being opened: this round's rewards, with a way to the Open tab. */
export default function OverviewRewards({ leagueId, rewards }: { leagueId: string; rewards: Rewards }) {
  if (usePathname() !== `/leagues/${leagueId}`) return null;
  const s = (n: number) => (n === 1 ? '' : 's');
  const why = rewards.reasons.includes('unbeaten')
    ? 'You won every match last round.'
    : rewards.reasons.includes('catch_up')
      ? 'A catch-up pack, for being behind the leader.'
      : 'A bonus for this round.';
  return (
    <>
      {rewards.packs > 0 && (
        <RewardStrip
          kind="pack"
          title={`+${rewards.packs} extra pack${s(rewards.packs)} this round`}
          text={why}
          href={`/leagues/${leagueId}/open`}
          action="Open packs"
        />
      )}
      {rewards.crafts > 0 && (
        <RewardStrip
          kind="craft"
          title={`${rewards.crafts} craft${s(rewards.crafts)} this round`}
          text="You lost every match last round. Once you’ve opened all your packs, pick any rare from them."
          href={`/leagues/${leagueId}/open#craft`}
          action="Go to packs"
        />
      )}
    </>
  );
}
