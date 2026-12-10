'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function LeagueTabs({ id, started }: { id: string; started: boolean }) {
  const path = usePathname();
  const tabs = [
    ['', 'Overview'],
    ...(started ? [['/open', 'Open packs'], ['/collection', 'Collection'], ['/deck', 'Deck'], ['/matches', 'Matches']] : []),
    ['/settings', 'Settings'],
    ['/packs', 'Packs'],
  ];
  return (
    <nav className="tabs">
      {tabs.map(([sub, label]) => {
        const href = `/leagues/${id}${sub}`;
        return (
          <Link key={sub} href={href} aria-current={path === href ? 'page' : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
