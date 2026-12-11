import { SkPage, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** League packs: the packs in this league. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <SkLines n={1} />
        <SkPacks n={6} />
      </SkSection>
    </SkPage>
  );
}
