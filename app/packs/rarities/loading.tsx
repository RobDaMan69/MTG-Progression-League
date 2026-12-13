import { SkPage, SkTitle, SkSection, SkLines } from '@/components/Skeleton';

/** Rarity check: a title and a list of cards. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="12ch" />
      <SkSection>
        <SkLines n={6} widths={['55%', '90%', '85%', '90%', '80%', '88%']} />
      </SkSection>
    </SkPage>
  );
}
