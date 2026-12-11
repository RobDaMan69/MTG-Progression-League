import { SkPage, SkTitle, SkSection, SkButtons, SkField, SkLeagueCards } from '@/components/Skeleton';

/** Leagues: all your leagues, then start and join side by side. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="7ch" />
      <SkSection>
        <SkLeagueCards n={3} />
      </SkSection>
      <div className="twocol">
        <SkSection>
          <SkField />
          <SkButtons n={1} />
        </SkSection>
        <SkSection>
          <SkField />
          <SkButtons n={1} />
        </SkSection>
      </div>
    </SkPage>
  );
}
