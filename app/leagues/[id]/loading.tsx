import { SkPage, SkSection, SkHero, SkBoard } from '@/components/Skeleton';

/** League overview: the banner, then the players (lobby) or the standings. */
export default function Loading() {
  return (
    <SkPage>
      <SkHero />
      <SkSection>
        <SkBoard n={4} />
      </SkSection>
    </SkPage>
  );
}
