import type { LeagueSettings } from '@/lib/settings';
import { describeSettings, ruleTiles } from '@/lib/describe';

/** The league's rules at a glance, with the full wording folded underneath. */
export default function RulesTiles({ settings, packs }: { settings: LeagueSettings; packs: { name: string }[] }) {
  return (
    <>
      <div className="stats">
        {ruleTiles(settings, packs).map((t) => (
          <div key={t.k} className="stat">
            <span className="k">{t.k}</span>
            <span className="v">{t.v}</span>
            {t.s && <span className="s">{t.s}</span>}
          </div>
        ))}
      </div>
      <details className="more">
        <summary>Full rules</summary>
        <ul>
          {describeSettings(settings, packs).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
