import { SkPage, SkSection, SkLines, SkButtons, SkColl, SkSwitch } from '@/components/Skeleton';

/** Deck: whose deck, your cards on the left, the deck panel on the right. */
export default function Loading() {
  return (
    <SkPage>
      <SkSwitch />
      <div className="builder">
        <div>
          <SkColl n={9} />
        </div>
        <SkSection>
          <SkLines n={1} widths={['30%']} />
          <SkButtons n={2} />
          <SkLines n={4} />
        </SkSection>
      </div>
    </SkPage>
  );
}
