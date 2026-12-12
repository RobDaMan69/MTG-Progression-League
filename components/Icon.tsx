/**
 * The header's icons, drawn as SVG so they look the same everywhere (symbol
 * characters like ⏻ are missing from many system fonts and show as a box).
 * They take the text colour, so hover colours still apply.
 */
const PATHS = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="M3.5 6l8.5 7 8.5-7" /></>,
  edit: <><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1z" /><path d="M14.5 6.5l3 3" /></>,
  power: <><path d="M12 3v9" /><path d="M7 5.8a8 8 0 1010 0" /></>,
  bolt: <><path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12L13 2z" /></>,
  signin: <><path d="M4 12h12" /><path d="M11 6l6 6-6 6" /><path d="M20 4v16" /></>,
} as const;

export default function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}
