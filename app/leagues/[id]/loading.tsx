import { SkPage, SkTitle, SkSection, SkLines, SkButtons, SkField, SkLeagueCards, SkPacks, SkCards, SkTable } from '@/components/Skeleton';

/** League overview: the round panel, standings and players. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection>
        <SkLines n={3} />
      </SkSection>
      <SkSection>
        <SkTable rows={3} cols={4} />
      </SkSection>
      <SkSection>
        <SkLines n={3} widths={['30%', '26%', '34%']} />
      </SkSection>
    </SkPage>
  );
}
