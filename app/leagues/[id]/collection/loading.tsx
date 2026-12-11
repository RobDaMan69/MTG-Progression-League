import { SkPage, SkSection, SkLines, SkButtons, SkCards } from '@/components/Skeleton';

/** Collection: whose collection, the filters, then the cards. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <SkLines n={1} widths={['45%']} />
      </SkSection>
      <SkSection heading={false}>
        <SkButtons n={4} />
        <SkCards n={12} />
      </SkSection>
    </SkPage>
  );
}
