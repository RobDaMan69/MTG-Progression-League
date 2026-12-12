import { SkPage, SkTitle, SkSection, SkLines } from '@/components/Skeleton';

/** History: the record tiles, rivals beside matches, then decks. */
export default function Loading() {
  return (
    <SkPage>
      <SkTitle width="7ch" />
      <SkSection>
        <div className="stats record4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="stat">
              <span className="k">&nbsp;</span>
              <span className="v">
                <span className="sk sk-text" style={{ width: '2ch' }}>
                  &nbsp;
                </span>
              </span>
            </div>
          ))}
        </div>
      </SkSection>
      <div className="ovgrid">
        <SkSection>
          <SkLines n={4} widths={['60%', '50%', '55%', '45%']} />
        </SkSection>
        <SkSection>
          <SkLines n={4} widths={['80%', '70%', '75%', '65%']} />
        </SkSection>
      </div>
      <SkSection>
        <SkLines n={3} widths={['40%', '35%', '45%']} />
      </SkSection>
    </SkPage>
  );
}
