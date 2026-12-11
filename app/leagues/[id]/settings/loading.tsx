import { SkPage, SkSection, SkLines } from '@/components/Skeleton';

/** Settings: the summary or the settings form. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection>
        <SkLines n={5} />
      </SkSection>
    </SkPage>
  );
}
