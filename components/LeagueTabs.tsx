'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function LeagueTabs({ id, started, done = false }: { id: string; started: boolean; done?: boolean }) {
  const path = usePathname();
  // Before the start: the lobby, its packs and its rules. Once it runs, the
  // packs are shown on the Rules tab (the Packs page is still there behind it).
  const tabs = started
    ? [['', 'Overview'], ...(done ? [] : [['/open', 'Open']]), ['/collection', 'Collection'], ['/deck', 'Deck'], ['/matches', 'Matches'], ['/settings', 'Rules']]
    : [['', 'Lobby'], ['/packs', 'Packs'], ['/settings', 'Rules']];
  return (
    <nav className="tabs">
      {tabs.map(([sub, label]) => {
        const href = `/leagues/${id}${sub}`;
        return (
          <Link key={sub} href={href} aria-current={path === href || (started && sub === '/settings' && path === `/leagues/${id}/packs`) ? 'page' : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
