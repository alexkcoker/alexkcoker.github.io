import type { Section as SectionData } from '@/data/content';
import { asset } from '@/lib/asset';
import Card from './Card';
import Reveal from './Reveal';

/**
 * A titled section containing a vertical stack of reveal-animated cards.
 *
 * `headingAs="h1"` lets a standalone page (e.g. /projects) reuse the section as
 * its main heading instead of nesting an h2 under no h1.
 */
export default function Section({
  section,
  headingAs: Heading = 'h2',
}: {
  section: SectionData;
  headingAs?: 'h1' | 'h2';
}) {
  return (
    <section id={section.id} className="mb-24">
      <Heading
        className={`text-[1.75rem] font-semibold ${section.intro ? 'mb-3' : 'mb-8'}`}
      >
        {section.heading}
      </Heading>
      {section.intro && (
        <p className="mb-8 max-w-prose text-text-secondary">{section.intro}</p>
      )}
      {/* Cards stack flush (no inter-card margin) to match the original CSS. */}
      {section.cards.map((card, i) => (
        <Reveal key={card.title ?? `${section.id}-${i}`}>
          <Card item={card} />
        </Reveal>
      ))}
      {section.more && <MoreLink more={section.more} spaced={section.cards.length > 0} />}
    </section>
  );
}

/**
 * Teaser for content on another page. A plain <a> through asset() (basePath
 * prefix) rather than next/link: in Next 16's static export, Link prefetches
 * `<route>/__next.<route>.__PAGE__.txt` while the build writes
 * `<route>/__next.<route>/__PAGE__.txt`, so every prefetch 404s on GitHub
 * Pages. A normal page load avoids that. The href keeps the trailing slash
 * that `trailingSlash: true` (next.config.mjs) exports routes with.
 */
function MoreLink({
  more,
  spaced,
}: {
  more: NonNullable<SectionData['more']>;
  spaced: boolean;
}) {
  return (
    <Reveal className={spaced ? 'mt-8' : undefined}>
      <a
        href={asset(more.href)}
        className="group block rounded border border-border bg-surface p-7 transition-[transform,box-shadow,border-color] duration-fast ease hover:-translate-y-1 hover:border-accent hover:shadow-card"
      >
        {more.titles && more.titles.length > 0 && (
          <ul className="mb-4 flex flex-col gap-1.5 text-text-primary">
            {more.titles.map((t) => (
              <li key={t} className="flex gap-3">
                <span aria-hidden className="text-accent">
                  ·
                </span>
                {t}
              </li>
            ))}
          </ul>
        )}
        <span className="font-medium text-accent">
          {more.label}{' '}
          <span
            aria-hidden
            className="inline-block transition-transform duration-fast ease group-hover:translate-x-1"
          >
            →
          </span>
        </span>
      </a>
    </Reveal>
  );
}
