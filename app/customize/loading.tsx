import { SkPage, SkTitle, SkSection, SkLines, SkButtons, SkField } from '@/components/Skeleton';

/** Customize: colour swatches, backgrounds, home art, then name and picture. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="9ch" />
      <SkSection>
        <SkLines n={1} />
        <SkButtons n={4} />
        <SkLines n={1} />
        <SkButtons n={4} />
      </SkSection>
      <SkSection>
        <SkField />
        <SkField />
      </SkSection>
    </SkPage>
  );
}
