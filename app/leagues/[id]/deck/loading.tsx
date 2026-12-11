import { SkPage, SkSection, SkLines, SkButtons, SkCards } from '@/components/Skeleton';

/** Deck: your cards on the left, the deck list on the right. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <SkLines n={1} widths={['45%']} />
      </SkSection>
      <div className="builder">
        <SkSection>
          <SkCards n={10} />
        </SkSection>
        <SkSection>
          <SkLines n={4} />
          <SkButtons n={1} />
        </SkSection>
      </div>
    </SkPage>
  );
}
