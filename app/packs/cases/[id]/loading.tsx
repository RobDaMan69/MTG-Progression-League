import { SkPage, SkTitle, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** A case: its name and the pack grids to tick. */
export default function Loading() {
  return (
    <SkPage>
      <SkLines n={1} widths={['8ch']} />
      <SkTitle width="8ch" />
      <SkSection heading={false}>
        <SkLines n={2} widths={['40%', '75%']} />
      </SkSection>
      <SkSection>
        <SkPacks n={5} />
      </SkSection>
    </SkPage>
  );
}
