'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { contact } from '@/data/content';
import { asset } from '@/lib/asset';

/**
 * `id` is the home-page section the link scrolls to (and that scroll-spy
 * watches). `page` makes the link go to a separate route instead; Projects
 * does both — it opens /projects, but still lights up while the home page's
 * Projects teaser is on screen.
 */
const LINKS: { id: string; label: string; page?: string }[] = [
  { id: 'about', label: 'About' },
  { id: 'playground', label: 'Try It' },
  { id: 'publications', label: 'Publications' },
  { id: 'research', label: 'Research' },
  { id: 'projects', label: 'Projects', page: '/projects/' },
];

/**
 * On the home page a section link stays a bare `#id` anchor (native smooth
 * scroll). Anywhere else it has to leave the page, so it becomes `/#id`
 * prefixed with the basePath via asset(). Cross-page links are plain <a>s,
 * not next/link: Link's prefetch of the other route's RSC segment 404s in
 * the static export (see the MoreLink comment in Section.tsx).
 */
function NavLink({
  href,
  className,
  onClick,
  current,
  children,
}: {
  href: string;
  className: string;
  onClick?: () => void;
  current?: boolean;
  children: ReactNode;
}) {
  const props = {
    className,
    onClick,
    'aria-current': current ? ('true' as const) : undefined,
  };
  return (
    <a href={href.startsWith('#') ? href : asset(href)} {...props}>
      {children}
    </a>
  );
}

/** Sticky top nav with anchor links, a mobile toggle, and scroll-spy highlighting. */
export default function Nav() {
  const pathname = usePathname() ?? '/';
  // usePathname excludes the basePath; strip the trailingSlash form too.
  const route = pathname.replace(/\/+$/, '') || '/';
  const onHome = route === '/';
  const [active, setActive] = useState<string>(onHome ? 'about' : '');
  const [open, setOpen] = useState(false);

  const hrefFor = (l: (typeof LINKS)[number]) =>
    l.page ?? (onHome ? `#${l.id}` : `/#${l.id}`);
  const isActive = (l: (typeof LINKS)[number]) =>
    onHome ? active === l.id : !!l.page && route === l.page.replace(/\/+$/, '');

  useEffect(() => {
    const sections = LINKS.map((l) => document.getElementById(l.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // Pick the entry closest to the top of the viewport among those visible.
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        const top = visible.reduce((a, b) =>
          a.boundingClientRect.top < b.boundingClientRect.top ? a : b,
        );
        setActive(top.target.id);
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: 0 },
    );

    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [onHome]);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1100px] items-center justify-between px-6 py-3">
        <NavLink
          href={onHome ? '#about' : '/'}
          className="text-sm font-semibold text-text-primary"
        >
          Alex Coker
        </NavLink>

        {/* Desktop links */}
        <nav className="hidden items-center gap-6 text-sm md:flex">
          {LINKS.map((l) => (
            <NavLink
              key={l.id}
              href={hrefFor(l)}
              current={isActive(l)}
              className={
                isActive(l)
                  ? 'font-medium text-accent'
                  : 'text-text-secondary hover:text-text-primary'
              }
            >
              {l.label}
            </NavLink>
          ))}
          <a
            href={asset(contact.cvPath)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-secondary hover:text-text-primary"
          >
            CV
          </a>
        </nav>

        {/* Mobile toggle */}
        <button
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="text-sm text-text-primary md:hidden"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <nav className="flex flex-col gap-1 border-t border-border px-6 py-3 text-sm md:hidden">
          {LINKS.map((l) => (
            <NavLink
              key={l.id}
              href={hrefFor(l)}
              onClick={() => setOpen(false)}
              current={isActive(l)}
              className={
                isActive(l)
                  ? 'py-1.5 font-medium text-accent'
                  : 'py-1.5 text-text-secondary'
              }
            >
              {l.label}
            </NavLink>
          ))}
          <a
            href={asset(contact.cvPath)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="py-1.5 text-text-secondary"
          >
            CV
          </a>
        </nav>
      )}
    </header>
  );
}
