'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Home', icon: '⌂' },
  { href: '/leagues', label: 'Leagues', icon: '⚔' },
  { href: '/packs', label: 'Packs', icon: '✦' },
  { href: '/history', label: 'History', icon: '⌛' },
  { href: '/customize', label: 'Customize', icon: '✎' },
];

/** The tabs down the left side. Add new sections to TABS. */
export default function SideNav() {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
  return (
    <nav className="side" aria-label="Site">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={active(t.href) ? 'page' : undefined}>
          <span className="icon" aria-hidden>
            {t.icon}
          </span>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
