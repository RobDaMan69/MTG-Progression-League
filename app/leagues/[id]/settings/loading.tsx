import { SkPage, SkSection, SkOpts } from '@/components/Skeleton';

/** Settings: groups of option rows. */
export default function Loading() {
  return (
    <SkPage>
      <div className="settings">
        <SkSection className="optgroup">
          <SkOpts n={2} />
        </SkSection>
        <SkSection className="optgroup">
          <SkOpts n={4} />
        </SkSection>
      </div>
    </SkPage>
  );
}
