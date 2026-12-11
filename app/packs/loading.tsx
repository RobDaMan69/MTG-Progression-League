import { SkPage, SkTitle, SkSection, SkButtons, SkPacks } from '@/components/Skeleton';

/** Your packs: the pack grid and the library buttons. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="9ch" />
      <SkSection heading={false}>
        <SkPacks n={5} />
        <SkButtons n={3} />
      </SkSection>
      <SkSection>
        <SkPacks n={5} />
      </SkSection>
    </SkPage>
  );
}
