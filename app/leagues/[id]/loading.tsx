import { SkPage, SkSection, SkHero, SkBoard, SkLines } from '@/components/Skeleton';

/** League overview: the banner, standings beside players, and the rules. */
export default function Loading() {
  return (
    <SkPage>
      <SkHero />
      <div className="ovgrid">
        <SkSection>
          <SkBoard n={4} />
        </SkSection>
        <SkSection>
          <SkLines n={4} widths={['40%', '35%', '45%', '30%']} />
        </SkSection>
      </div>
      <SkSection>
        <SkLines n={2} />
      </SkSection>
    </SkPage>
  );
}
