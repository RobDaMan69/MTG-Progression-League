/**
 * Loading placeholders shaped like the content they stand in for. Each piece
 * reuses the real page's classes (section, .grid, .leaguecards, .twocol, …)
 * so it takes the same space, and nothing moves when the content arrives.
 */

type Kids = { children?: React.ReactNode };

/** The page heading, as ScreenHead draws it: a kicker over the title, with the line beneath. */
export function SkTitle({ width = '9ch', kicker = true }: { width?: string; kicker?: boolean }) {
  return (
    <header className="screen-head" aria-hidden>
      <div className="titles">
        {kicker && (
          <span className="kicker">
            <span className="sk sk-text" style={{ width: '10ch' }}>
              &nbsp;
            </span>
          </span>
        )}
        <h1 className="sk-h1">
          <span className="sk sk-text" style={{ width }}>
            &nbsp;
          </span>
        </h1>
      </div>
    </header>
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

/** Sealed packs on a shelf, the same size as the pack tiles. */
export function SkPacks({ n = 4 }: { n?: number }) {
  return (
    <div className="shelf" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="packlink">
          <div className="booster sk sk-booster" />
          <span className="packmeta">
            <span className="sk sk-text" style={{ width: '14ch' }}>
              &nbsp;
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Option rows, as in the settings: a name on the left and a control on the right. */
export function SkOpts({ n = 3 }: { n?: number }) {
  return (
    <div className="opts" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="opt">
          <div className="opt-l">
            <span className="opt-name">
              <span className="sk sk-text" style={{ width: `${10 + ((i * 5) % 9)}ch` }}>
                &nbsp;
              </span>
            </span>
          </div>
          <div className="opt-c">
            <span className="sk num" style={{ width: 136 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The league banner: kicker, big line, round track and buttons. */
export function SkHero() {
  return (
    <section className="lhero sk-section" aria-hidden>
      <span className="kicker">
        <span className="sk sk-text" style={{ width: '8ch' }}>
          &nbsp;
        </span>
      </span>
      <div className="big">
        <span className="sk sk-text" style={{ width: '14ch' }}>
          &nbsp;
        </span>
      </div>
      <div className="track">
        {[0, 1, 2, 3].map((i) => (
          <span key={i}>&nbsp;</span>
        ))}
      </div>
      <p className="sub">
        <span className="sk sk-text" style={{ width: '24ch' }}>
          &nbsp;
        </span>
      </p>
      <div className="ctas">
        <span className="sk sk-button" />
        <span className="sk sk-button" />
      </div>
    </section>
  );
}

/** Leaderboard or roster rows. */
export function SkBoard({ n = 4 }: { n?: number }) {
  return (
    <ol className="board" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <li key={i}>
          <span className="rank">&nbsp;</span>
          <span className="sk" style={{ width: 40, height: 40, clipPath: 'polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)' }} />
          <span className="who">
            <span className="nm">
              <span className="sk sk-text" style={{ width: '9ch' }}>
                &nbsp;
              </span>
            </span>
            <span className="bar" />
          </span>
          <span className="st" />
          <span className="rec">
            <span className="sk sk-text" style={{ width: '3ch' }}>
              &nbsp;
            </span>
          </span>
        </li>
      ))}
    </ol>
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

/** The Rules screen's first panel: name, two rows of big choices and two options. */
export function SkRules() {
  const tile = (named: boolean) => (i: number) => (
    <span key={i} className="raw choice" style={{ cursor: 'default' }}>
      <span className="cv">
        <span className="sk sk-text" style={{ width: '3ch' }}>
          &nbsp;
        </span>
      </span>
      {named && <span className="cn">&nbsp;</span>}
      <span className="cs">&nbsp;</span>
    </span>
  );
  return (
    <section className="optgroup quick sk-section" aria-hidden>
      <h2>&nbsp;</h2>
      <div className="namerow">
        <span className="kicker">&nbsp;</span>
        <span className="sk" style={{ display: 'block', width: 'min(460px,100%)', height: 42 }} />
      </div>
      <div className="choicerow">
        <span className="kicker">&nbsp;</span>
        <div className="choices">{[0, 1, 2].map(tile(true))}</div>
      </div>
      <div className="choicerow">
        <span className="kicker">&nbsp;</span>
        <div className="choices two">{[0, 1].map(tile(false))}</div>
      </div>
      <SkOpts n={2} />
    </section>
  );
}

/** Whose cards: the row of player chips. */
export function SkSwitch({ n = 4 }: { n?: number }) {
  return (
    <div className="pswitch" aria-hidden>
      <nav>
        {Array.from({ length: n }, (_, i) => (
          <a key={i}>
            <span className="sk" style={{ width: 24, height: 24, borderRadius: '50%' }} />
            <span className="sk sk-text" style={{ width: `${4 + (i % 3)}ch` }}>
              &​nbsp;
            </span>
          </a>
        ))}
      </nav>
    </div>
  );
}

/** The collection's heading, rarity counts and toolbar, then cards. */
export function SkColl({ n = 10 }: { n?: number }) {
  return (
    <section className="coll sk-section" aria-hidden>
      <h2>
        <span className="sk sk-text" style={{ width: '10ch' }}>
          &nbsp;
        </span>
      </h2>
      <div className="rcounts">
        <span>&nbsp;</span>
      </div>
      <div className="toolbar">
        <span className="sk" style={{ flex: '1 1 180px', height: 40 }} />
        <span className="sk" style={{ width: 120, height: 40 }} />
      </div>
      <SkCards n={n} />
    </section>
  );
}

/** Versus rows, as on Matches. */
export function SkVs({ n = 3 }: { n?: number }) {
  return (
    <ul className="vslist" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className="vs">
          <span className="vsside">
            <span className="sk" style={{ width: 44, height: 44 }} />
            <span>
              <span className="vslabel">&nbsp;</span>
              <span className="vsname">
                <span className="sk sk-text" style={{ width: '7ch' }}>
                  &nbsp;
                </span>
              </span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
