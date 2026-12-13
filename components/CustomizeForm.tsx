'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { savePrefs } from '@/app/leagues/actions';
import { BACKGROUNDS, BUTTON_COLORS, DEFAULT_PREFS, HIGHLIGHTS, prefsStyle, type Prefs } from '@/lib/prefs';
import CardSearch from './CardSearch';

/** Colours, background and home screen art. Changes preview at once and are saved with the button. */
export default function CustomizeForm({ initial }: { initial: Prefs }) {
  const [p, setP] = useState<Prefs>(initial);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const set = (x: Partial<Prefs>) => {
    const next = { ...p, ...x };
    setP(next);
    setMsg('');
    // Preview on the page right away.
    const root = document.documentElement;
    for (const [k, v] of Object.entries(prefsStyle(next))) root.style.setProperty(k, v);
    root.dataset.bg = next.background;
    root.dataset.motion = next.motion ? 'on' : 'off';
  };
  const swatches = (list: readonly { name: string; hex: string }[], value: string, pick: (hex: string) => void, label: string) => (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {list.map((c) => (
        <button
          key={c.hex}
          type="button"
          role="radio"
          aria-checked={value === c.hex}
          className={'swatch' + (value === c.hex ? ' on' : '')}
          style={{ background: c.hex }}
          title={c.name}
          onClick={() => pick(c.hex)}
        >
          <span>{c.name}</span>
        </button>
      ))}
      <label className="swatch custom" title="Any colour">
        <input type="color" value={value} onChange={(e) => pick(e.target.value)} aria-label={`${label}: any colour`} />
        <span>Custom</span>
      </label>
    </div>
  );

  return (
    <>
      <section>
        <h2>Buttons</h2>
        <p className="muted">The colour of buttons across the site. The five Magic colours, or any you like.</p>
        {swatches(BUTTON_COLORS, p.buttons, (hex) => set({ buttons: hex }), 'Button colour')}
        <p>
          <button type="button">Preview button</button>
        </p>
      </section>
      <section>
        <h2>Highlights</h2>
        <p className="muted">The bars and glow on the home menu, the current tab and your player card.</p>
        {swatches(HIGHLIGHTS, p.highlight, (hex) => set({ highlight: hex }), 'Highlight colour')}
      </section>
      <section>
        <h2>Background</h2>
        <div className="bgpick" role="radiogroup" aria-label="Background">
          {BACKGROUNDS.map((b) => (
            <button
              key={b.id}
              type="button"
              role="radio"
              aria-checked={p.background === b.id}
              className={'bgtile bg-' + b.id + (p.background === b.id ? ' on' : '')}
              onClick={() => set({ background: b.id })}
            >
              <span>{b.name}</span>
            </button>
          ))}
        </div>
        <label>
          <input type="checkbox" checked={p.motion} onChange={(e) => set({ motion: e.target.checked })} /> Slowly drifting
        </label>
        <p className="muted">Site slow on this computer? Press Lite in the top bar to turn the effects off here only.</p>
      </section>
      <section>
        <h2>Home screen art</h2>
        {p.art ? (
          <div className="artpick">
            <img src={p.art.art} alt={p.art.name} loading="lazy" decoding="async" />
            <span>
              <strong>{p.art.name}</strong>
              <br />
              <span className="muted">Art by {p.art.artist}, © Wizards of the Coast</span>
              <br />
              <button type="button" className="link" onClick={() => set({ art: null })}>
                Use a random card each visit instead
              </button>
            </span>
          </div>
        ) : (
          <p className="muted">A random card from the site each time you come to the home screen. Search to pick one card instead.</p>
        )}
        <CardSearch label="Search a card for your home screen" small onCover={(c) => set({ art: { art: c.art, artist: c.artist, name: c.name } })} />
      </section>
      <div className="savebar">
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await savePrefs(p);
            setBusy(false);
            setMsg(r.ok ? 'Saved.' : r.error);
            if (r.ok) router.refresh();
          }}
        >
          Save changes
        </button>{' '}
        <button type="button" className="secondary" title="Back to the default look" onClick={() => set(DEFAULT_PREFS)}>
          Reset
        </button>{' '}
        <span role="status" className={msg === 'Saved.' ? 'ok' : 'error'}>
          {msg}
        </span>
      </div>
    </>
  );
}
