import { RARITIES } from '@/lib/packs';

export const OPENER_NOTE = 'Uses this pack’s odds. Nothing is saved.';

const input = (w?: number | string) => <span className="sk sk-input" style={{ width: w ?? '100%' }} />;

/**
 * The pack editor's boxes with real labels and placeholder values, so a page
 * can show it while the pack loads and nothing moves when it arrives.
 * Measured against the real editor at desktop and phone widths.
 */
export default function PackEditorSkeleton({ bar }: { bar: React.ReactNode }) {
  return (
    <>
      <div className="pe-bar">{bar}</div>
      <section className="pe-main">
        <div className="pe-preview">
          <div className="wrap">
            <div className="booster sk sk-booster" />
          </div>
          <div className="pe-open">
            <span className="sk sk-button" style={{ width: '100%', height: 38, margin: 0 }} />
            <span className="muted">{OPENER_NOTE}</span>
          </div>
        </div>
        <div className="pe-settings">
          <h2>Pack details</h2>
          <div className="pe-fields">
            <span className="pe-field"><span>Name</span>{input()}</span>
            <span className="pe-field"><span>Cards per pack</span>{input()}</span>
          </div>
          <h3 className="pe-sub">Odds</h3>
          <table className="pe-odds">
            <thead>
              <tr><th>Rarity</th><th>Guaranteed</th><th>Weight</th><th>Cards</th></tr>
            </thead>
            <tbody>
              {RARITIES.map((r) => (
                <tr key={r}>
                  <td><span className={'pe-rar ' + r}>{r}</span></td>
                  <td>{input('5.5em')}</td>
                  <td>{input('5.5em')}</td>
                  <td className="pe-num">–</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted pe-help">
            Guaranteed cards are drawn first. Each remaining slot picks a rarity in proportion to the weights.
          </p>
          <h3 className="pe-sub">Cover art</h3>
          <div className="pe-search pe-cover">
            <span className="pe-field"><span>Search a card</span>{input()}</span>
            <p role="status" />
            <div className="grid small" />
          </div>
        </div>
      </section>
      <section>
        <div className="pe-head">
          <h2>Cards in this pack</h2>
          <div className="filters">
            <span className="sk sk-input" style={{ width: 300 }} />
          </div>
        </div>
        <div className="sk pe-add pe-add-sk" />
        <div className="grid pe-cards">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="pe-card">
              <span className="sk sk-mtgcard" />
              <span className="sk sk-input" style={{ width: '100%', height: 34 }} />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
