import Link from 'next/link';
import Avatar from './Avatar';

type P = { id: string; name: string; avatar: string | null; bot?: boolean };

/** Whose cards to look at: a row of player chips, yours first. Bots are left out (they have no cards). */
export default function PlayerSwitch({ players, me, viewing, base, note }: { players: P[]; me: string; viewing: string; base: string; note?: string }) {
  const list = [...players.filter((p) => p.id === me), ...players.filter((p) => p.id !== me && !p.bot)];
  return (
    <div className="pswitch">
      <nav aria-label="Whose cards">
        {list.map((p) => (
          <Link key={p.id} href={p.id === me ? base : `${base}?player=${p.id}`} aria-current={p.id === viewing ? 'page' : undefined} scroll={false}>
            <Avatar art={p.avatar} name={p.name} size={24} />
            {p.id === me ? 'You' : p.name}
          </Link>
        ))}
      </nav>
      {note && <span className="muted">{note}</span>}
    </div>
  );
}
