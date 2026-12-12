/**
 * A page's title, game-menu style: a small glowing kicker over the big title,
 * with a line fading out beneath and optional buttons on the right.
 */
export default function ScreenHead({
  kicker,
  title,
  children,
}: {
  kicker?: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="screen-head">
      <div className="titles">
        {kicker && <span className="kicker">{kicker}</span>}
        <h1>{title}</h1>
      </div>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}
