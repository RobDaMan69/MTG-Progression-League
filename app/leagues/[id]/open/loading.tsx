import { SkPage, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** Open packs: the round status line and the packs to open. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <SkLines n={2} />
        <SkPacks n={4} />
      </SkSection>
    </SkPage>
  );
}
