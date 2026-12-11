/**
 * The site logo, lettered in the style of the classic Magic logo: a big first
 * letter, the word in gold to orange with a thick red outline and a black edge,
 * and "The League" in white underneath to the right.
 * `id` must be unique on the page: the gradients are looked up by it.
 */
export default function Logo({ id = 'logo-gold' }: { id?: string }) {
  const base = { fontFamily: 'var(--font-logo)', strokeLinejoin: 'round' as const, paintOrder: 'stroke' } as const;
  const word = (fill: string, stroke: string, width: number) => (
    <text {...base} x={8} y={74} fill={fill} stroke={stroke} strokeWidth={width} textLength={474} lengthAdjust="spacingAndGlyphs">
      <tspan fontSize={92} dy={8}>
        P
      </tspan>
      <tspan fontSize={66} dy={-8}>
        ROGRESSION
      </tspan>
    </text>
  );
  return (
    <svg className="logo" viewBox="0 0 490 132" role="img" aria-label="Progression: The League">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe866" />
          <stop offset=".35" stopColor="#ffc22e" />
          <stop offset=".62" stopColor="#f08a12" />
          <stop offset=".85" stopColor="#ffb21e" />
          <stop offset="1" stopColor="#ffe14d" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".4" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g filter="drop-shadow(0 4px 3px rgba(0,0,0,.6))">
        {word('#120a0a', '#120a0a', 17)}
        {word(`url(#${id})`, '#e0262a', 10)}
        {word(`url(#${id})`, '#3a0808', 1.6)}
        {word(`url(#${id}-shine)`, 'none', 0)}
      </g>
      <text
        x={482}
        y={124}
        textAnchor="end"
        fontFamily="var(--font-league)"
        fontWeight={700}
        fontSize={38}
        fill="#fff"
        stroke="#120a0a"
        strokeWidth={6}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        The League
      </text>
    </svg>
  );
}
