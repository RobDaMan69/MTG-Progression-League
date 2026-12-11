/**
 * Loading placeholders shaped like the content they stand in for. Each piece
 * reuses the real page's classes (section, .grid, .leaguecards, .twocol, …)
 * so it takes the same space, and nothing moves when the content arrives.
 */

type Kids = { children?: React.ReactNode };

/** The page heading (same size and highlight bar as an h1). */
export function SkTitle({ width = '9ch' }: { width?: string }) {
  return (
    <h1 aria-hidden className="sk-h1">
      <span className="sk sk-text" style={{ width }}>
        &nbsp;
      </span>
    </h1>
  );
}

/** A panel with an optional heading-sized bar, like a real section. */
export function SkSection({ heading = true, className = '', children }: Kids & { heading?: boolean; className?: string }) {
  return (
    <section className={'sk-section ' + className} aria-hidden>
      {heading && (
        <h2>
          <span className="sk sk-text" style={{ width: '12ch' }}>
            &nbsp;
          </span>
        </h2>
      )}
      {children}
    </section>
  );
}

/** Lines of body text. */
export function SkLines({ n = 2, widths = ['85%', '60%', '72%', '40%'] }: { n?: number; widths?: string[] }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <p key={i} className="sk-p">
          <span className="sk sk-text" style={{ width: widths[i % widths.length] }}>
            &nbsp;
          </span>
        </p>
      ))}
    </>
  );
}

/** A row of buttons. */
export function SkButtons({ n = 2 }: { n?: number }) {
  return (
    <p className="sk-p">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="sk sk-button" />
      ))}
    </p>
  );
}

/** A labelled input, as in the forms. */
export function SkField() {
  return (
    <p className="sk-p sk-field">
      <span className="sk sk-text" style={{ width: '7ch' }}>
        &nbsp;
      </span>
      <span className="sk sk-input" />
    </p>
  );
}

/** League cards, in the same grid as LeagueList. */
export function SkLeagueCards({ n = 3, compact = false }: { n?: number; compact?: boolean }) {
  return (
    <div className={compact ? 'leaguecards compact' : 'leaguecards'} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="leaguecard sk-card">
          <span className="sk sk-line w60" />
          <span className="sk sk-line w80" />
          <span className="sk sk-line w40" />
        </div>
      ))}
    </div>
  );
}

/** Sealed packs, in the same grid and size as the pack tiles. */
export function SkPacks({ n = 4 }: { n?: number }) {
  return (
    <div className="grid" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="packlink">
          <div className="booster sk sk-booster" />
          <span className="sk sk-text" style={{ width: '10ch' }}>
            &nbsp;
          </span>
        </div>
      ))}
    </div>
  );
}

/** Magic cards (488×680), in the same grid as collections and pack lists. */
export function SkCards({ n = 10 }: { n?: number }) {
  return (
    <div className="grid" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="sk sk-mtgcard" />
      ))}
    </div>
  );
}

/** A table with a header row. */
export function SkTable({ rows = 4, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <table className="h2h sk-table" aria-hidden>
      <thead>
        <tr>
          {Array.from({ length: cols }, (_, c) => (
            <th key={c}>
              <span className="sk sk-text" style={{ width: c ? '3ch' : '8ch' }}>
                &nbsp;
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r}>
            {Array.from({ length: cols }, (_, c) => (
              <td key={c}>
                <span className="sk sk-text" style={{ width: c ? '2ch' : '12ch' }}>
                  &nbsp;
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Wraps a page's placeholders: announced to screen readers as loading. */
export function SkPage({ children }: Kids) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}

/** Generic fallback: a title and two panels. */
export default function Skeleton({ title = true, panels = 2 }: { title?: boolean; panels?: number }) {
  return (
    <SkPage>
      {title && <SkTitle />}
      {Array.from({ length: panels }, (_, i) => (
        <SkSection key={i}>
          <SkLines n={3} />
        </SkSection>
      ))}
    </SkPage>
  );
}
