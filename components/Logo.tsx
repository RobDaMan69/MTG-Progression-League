/**
 * The site logo: "Progression" in gold with a red and black outline, and
 * "The League" in white blackletter underneath. Our own lettering in the
 * spirit of classic Magic, not Wizards' logo.
 */
/** `id` must be unique on the page: the gradient is looked up by it. */
export default function Logo({ id = 'logo-gold' }: { id?: string }) {
  const word = { x: 4, y: 60, fontSize: 60, fontFamily: 'var(--font-logo)', strokeLinejoin: 'round' as const, paintOrder: 'stroke' };
  return (
    <svg className="logo" viewBox="0 0 400 104" role="img" aria-label="Progression: The League">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe45c" />
          <stop offset=".55" stopColor="#f5a623" />
          <stop offset="1" stopColor="#ffd23f" />
        </linearGradient>
      </defs>
      <text {...word} fill={`url(#${id})`} stroke="#120a0a" strokeWidth={15}>
        Progression
      </text>
      <text {...word} fill={`url(#${id})`} stroke="#d9282a" strokeWidth={8.5}>
        Progression
      </text>
      <text {...word} fill={`url(#${id})`} stroke="#120a0a" strokeWidth={1.4}>
        Progression
      </text>
      <text
        x={396}
        y={98}
        textAnchor="end"
        fontFamily="var(--font-league)"
        fontWeight={700}
        fontSize={32}
        fill="#fff"
        stroke="#120a0a"
        strokeWidth={5}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        The League
      </text>
    </svg>
  );
}
