import Link from 'next/link';

/**
 * A round reward (extra packs or crafts), shown big on the Open and Deck pages:
 * what you got, why, and what happens next. `done` dims it once it's used up.
 */
export default function RewardStrip({
  kind,
  title,
  text,
  href,
  action,
  done = false,
  id,
}: {
  kind: 'pack' | 'craft';
  title: string;
  text: React.ReactNode;
  href?: string;
  action?: string;
  done?: boolean;
  id?: string;
}) {
  return (
    <div className={`rewardstrip ${kind}${done ? ' done' : ''}`} id={id} role="status">
      <span className="rsicon" aria-hidden>
        {done ? '✓' : kind === 'pack' ? '+' : '◆'}
      </span>
      <div className="rsbody">
        <span className="rskick">{done ? 'Reward used' : 'Round reward'}</span>
        <strong className="rstitle">{title}</strong>
        <span className="rstext">{text}</span>
      </div>
      {href && action && (
        <Link className="button rsgo" href={href}>
          {action}
        </Link>
      )}
    </div>
  );
}
