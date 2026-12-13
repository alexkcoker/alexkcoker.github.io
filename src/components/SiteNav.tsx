'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { about, contact, hero } from '@/data/content';
import { asset } from '@/lib/asset';
import { NAV, routeKey } from '@/lib/site';
import { CvIcon, GitHubIcon, LinkedInIcon, MailIcon } from './Icons';
import ObfuscatedEmail from './ObfuscatedEmail';

/**
 * Site navigation: a sticky left sidebar from md (769px) up, and a top bar
 * with a dropdown drawer below that.
 *
 * Every link is a plain <a> through asset() (basePath prefix), not
 * next/link: in this Next 16 static export, Link prefetches
 * `<route>/__next.<route>.__PAGE__.txt` while the build writes
 * `<route>/__next.<route>/__PAGE__.txt`, so each prefetch 404s on GitHub
 * Pages. Full page loads avoid that entirely.
 */

const iconLink =
  'inline-flex h-9 w-9 items-center justify-center rounded-full text-text-secondary transition-colors duration-fast hover:bg-surface hover:text-accent';

function IconLinks() {
  return (
    <div className="flex items-center gap-1">
      <ObfuscatedEmail user={contact.emailUser} domain={contact.emailDomain} className={iconLink}>
        <MailIcon />
      </ObfuscatedEmail>
      <a href={contact.github} target="_blank" rel="noopener noreferrer" className={iconLink} aria-label="GitHub" title="GitHub">
        <GitHubIcon />
      </a>
      <a href={contact.linkedin} target="_blank" rel="noopener noreferrer" className={iconLink} aria-label="LinkedIn" title="LinkedIn">
        <LinkedInIcon />
      </a>
      <a href={asset(contact.cvPath)} target="_blank" rel="noopener noreferrer" className={iconLink} aria-label="CV (PDF)" title="CV (PDF)">
        <CvIcon />
      </a>
    </div>
  );
}

function NavList({
  current,
  onPick,
  className = '',
}: {
  current: string;
  onPick?: () => void;
  className?: string;
}) {
  return (
    <ul className={`flex flex-col ${className}`}>
      {NAV.map((item) => {
        const active = routeKey(item.href) === current;
        return (
          <li key={item.href}>
            <a
              href={asset(item.href)}
              onClick={onPick}
              aria-current={active ? 'page' : undefined}
              className={`-ml-3 block border-l-2 py-1.5 pl-3 text-[0.95rem] transition-colors duration-fast ${
                active
                  ? 'border-accent font-medium text-accent'
                  : 'border-transparent text-text-secondary hover:border-border hover:text-text-primary'
              }`}
            >
              {item.label}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function SiteNav() {
  // usePathname excludes the basePath, so it compares directly with NAV.
  const current = routeKey(usePathname() ?? '/');
  const [open, setOpen] = useState(false);
  const drawerId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  // While the drawer is open: focus its first link, keep Tab cycling inside
  // the bar + drawer, close on Escape (returning focus to the button), close
  // on an outside click, and close if the window grows past the breakpoint.
  useEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    const bar = barRef.current;
    drawer?.querySelector<HTMLElement>('a, button')?.focus();

    const focusables = () =>
      [buttonRef.current, ...(drawer?.querySelectorAll<HTMLElement>('a[href], button') ?? [])].filter(
        (el): el is HTMLElement => !!el,
      );

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      } else if (e.key === 'Tab') {
        const els = focusables();
        const i = els.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && (i <= 0)) {
          e.preventDefault();
          els[els.length - 1]?.focus();
        } else if (!e.shiftKey && i === els.length - 1) {
          e.preventDefault();
          els[0]?.focus();
        }
      }
    };
    const onDown = (e: PointerEvent) => {
      if (bar && !bar.contains(e.target as Node)) setOpen(false);
    };
    const mq = window.matchMedia('(min-width: 769px)');
    const onMq = () => mq.matches && setOpen(false);

    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    mq.addEventListener('change', onMq);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
      mq.removeEventListener('change', onMq);
    };
  }, [open]);

  return (
    <>
      {/* ================= Desktop sidebar ================= */}
      <aside className="hidden md:block md:w-[260px] md:shrink-0" aria-label="Site">
        <div className="sticky top-0 flex max-h-screen flex-col gap-7 overflow-y-auto py-16 pr-10">
          <a href={asset('/')} className="group flex flex-col gap-4" aria-label={`${hero.name}, home`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset(about.headshot)}
              alt=""
              width={112}
              height={112}
              className="h-28 w-28 rounded-full object-cover ring-1 ring-border"
            />
            <span>
              <span className="block font-serif text-[1.55rem] font-semibold leading-tight text-text-primary group-hover:text-accent">
                {hero.name}
              </span>
              <span className="mt-1 block text-sm leading-snug text-text-secondary">{hero.title}</span>
            </span>
          </a>
          <IconLinks />
          <nav aria-label="Main">
            <NavList current={current} />
          </nav>
        </div>
      </aside>

      {/* ================= Mobile top bar + drawer ================= */}
      <div ref={barRef} className="sticky top-0 z-40 md:hidden">
        <div className="flex h-14 items-center justify-between border-b border-border bg-bg/95 px-5 backdrop-blur">
          <a href={asset('/')} className="flex items-center gap-2.5 font-serif text-lg font-semibold text-text-primary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset(about.headshot)} alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" />
            {hero.name}
          </a>
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={drawerId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex h-9 items-center gap-2 rounded-sm border border-border px-3 text-sm text-text-primary"
          >
            <span aria-hidden className="relative block h-3 w-4">
              <span className={`absolute left-0 top-0 h-[1.5px] w-4 bg-current transition-transform duration-fast ${open ? 'translate-y-[5px] rotate-45' : ''}`} />
              <span className={`absolute left-0 top-[5px] h-[1.5px] w-4 bg-current transition-opacity duration-fast ${open ? 'opacity-0' : ''}`} />
              <span className={`absolute left-0 top-[10px] h-[1.5px] w-4 bg-current transition-transform duration-fast ${open ? '-translate-y-[5px] -rotate-45' : ''}`} />
            </span>
            {open ? 'Close' : 'Menu'}
          </button>
        </div>
        {/* Absolutely positioned under the bar, so opening it shifts nothing. */}
        <div
          ref={drawerRef}
          id={drawerId}
          hidden={!open}
          className="absolute inset-x-0 top-14 border-b border-border bg-bg px-5 pb-5 pt-3 shadow-card"
        >
          <nav aria-label="Main">
            <NavList current={current} onPick={() => setOpen(false)} className="pl-3" />
          </nav>
          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-2 text-sm text-text-secondary">{hero.title}</p>
            <IconLinks />
          </div>
        </div>
      </div>
    </>
  );
}
