import { SkPage, SkSection, SkLines, SkPacks } from '@/components/Skeleton';

/** Open packs: packs left, then the packs to open. */
export default function Loading() {
  return (
    <SkPage>
      <SkSection heading={false}>
        <div className="openhead">
          <div className="openstat">
            <div>
              <span className="kicker" style={{ marginLeft: 0 }}>
                <span className="sk sk-text" style={{ width: '10ch' }}>
                  &nbsp;
                </span>
              </span>
              <div className="big">
                <span className="sk sk-text" style={{ width: '6ch' }}>
                  &nbsp;
                </span>
              </div>
            </div>
          </div>
        </div>
        <SkLines n={1} widths={['55%']} />
        <SkPacks n={4} />
      </SkSection>
    </SkPage>
  );
}
