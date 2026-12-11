'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface MenuItem {
  href: string;
  label: string;
  hint: string;
}

/** The big menu. The section you're in gets the thick glowing bar. */
export default function MenuLinks({ items }: { items: MenuItem[] }) {
  const path = usePathname();
  const on = (href: string) => path === href || path.startsWith(href + '/');
  return (
    <nav className="mdmenu" aria-label="Main menu">
      {items.map((m, i) => (
        <Link key={m.href} href={m.href} className={(i === 0 ? 'first' : '') + (on(m.href) ? ' on' : '')} aria-current={on(m.href) ? 'page' : undefined}>
          <span className="label">{m.label}</span>
          <span className="hint">{m.hint}</span>
        </Link>
      ))}
    </nav>
  );
}
