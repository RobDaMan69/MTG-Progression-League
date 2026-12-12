import { SkPage, SkRules } from '@/components/Skeleton';

/** Rules: the big choices, then the folded custom rules. */
export default function Loading() {
  return (
    <SkPage>
      <div className="settings">
        <SkRules />
        <div className="custom sk-section" aria-hidden style={{ height: 54, marginBottom: 18 }} />
      </div>
    </SkPage>
  );
}
