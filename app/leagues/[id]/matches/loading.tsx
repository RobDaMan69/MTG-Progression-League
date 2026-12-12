import { SkPage, SkSection, SkVs } from '@/components/Skeleton';

/** Matches: your matches as versus rows, then each round folded up. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection>
        <SkVs n={3} />
      </SkSection>
      {[0, 1].map((i) => (
        <div key={i} className="custom sk-section" aria-hidden style={{ height: 54, marginBottom: 18 }} />
      ))}
    </SkPage>
  );
}
