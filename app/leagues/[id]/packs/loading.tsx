import { SkPage, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** League packs: the picker's count bar and shelves, or the packs in the league. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <SkLines n={1} widths={['30%']} />
      </SkSection>
      <SkSection>
        <SkPacks n={5} />
      </SkSection>
    </SkPage>
  );
}
