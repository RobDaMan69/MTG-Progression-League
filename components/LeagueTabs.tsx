'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

export default function LeagueTabs({ id, started, done = false }: { id: string; started: boolean; done?: boolean }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // On a phone the tabs scroll sideways: keep the current tab in view, and fade
  // the edge that has more tabs past it so it's clear the row scrolls.
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const edges = () => {
      const more = el.scrollWidth - el.clientWidth;
      el.dataset.more = more < 2 ? '' : (el.scrollLeft > 2 ? 'l' : '') + (el.scrollLeft < more - 2 ? 'r' : '');
    };
    const cur = el.querySelector<HTMLElement>('[aria-current]');
    if (cur && el.scrollWidth > el.clientWidth) el.scrollLeft += cur.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - cur.offsetWidth) / 2;
    edges();
    el.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges, { passive: true });
    return () => {
      el.removeEventListener('scroll', edges);
      window.removeEventListener('resize', edges);
    };
  }, [path]);
  const tabs = started
    ? [['', 'Overview'], ...(done ? [] : [['/open', 'Open']]), ['/collection', 'Collection'], ['/deck', 'Deck'], ['/matches', 'Matches'], ['/settings', 'Rules']]
    : [['', 'Lobby'], ['/packs', 'Packs'], ['/settings', 'Rules']];
  return (
    <nav className="tabs" ref={nav}>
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
