import { SkPage, SkSection, SkLines, SkButtons, SkTable } from '@/components/Skeleton';

/** Matches: your matches to report, standings, then every round. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection>
        <SkLines n={2} />
        <SkButtons n={2} />
      </SkSection>
      <SkSection>
        <SkTable rows={3} cols={4} />
      </SkSection>
      <SkSection>
        <SkLines n={3} />
      </SkSection>
    </SkPage>
  );
}
