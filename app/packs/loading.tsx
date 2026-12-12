import { SkPage, SkTitle, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** Packs: your packs, cases and the default packs, each a shelf. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="5ch" />
      <SkSection>
        <SkPacks n={5} />
      </SkSection>
      <SkSection>
        <SkLines n={1} widths={['50%']} />
        <SkPacks n={3} />
      </SkSection>
    </SkPage>
  );
}
