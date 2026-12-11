import { SkPage, SkTitle, SkSection, SkTable } from '@/components/Skeleton';

/** History: the record bar, head-to-head table, matches and decks. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="7ch" />
      <SkSection heading={false} className="record">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i}>
            <span className="num">
              <span className="sk sk-text" style={{ width: '2ch' }}>
                &nbsp;
              </span>
            </span>
            <span>
              <span className="sk sk-text" style={{ width: '6ch' }}>
                &nbsp;
              </span>
            </span>
          </div>
        ))}
        <p className="muted" style={{ flexBasis: '100%', margin: 0 }}>
          &nbsp;
        </p>
      </SkSection>
      <SkSection>
        <SkTable rows={4} cols={5} />
      </SkSection>
      <SkSection>
        <SkTable rows={4} cols={4} />
      </SkSection>
    </SkPage>
  );
}
