import type { Section as SectionData } from '@/data/content';
import { asset } from '@/lib/asset';
import { PageHeader } from './Section';
import LightboxImage from './LightboxImage';
import Reveal from './Reveal';
import Slideshow from './Slideshow';
import TextWithLink from './TextWithLink';

/**
 * Compact vertical timeline for /awards. Entries are mostly text with one
 * photo, so a small thumbnail beside the text (click to enlarge) replaces the
 * old big-media card; an entry with a slideshow keeps it, below the text.
 */
export default function AwardsTimeline({ section }: { section: SectionData }) {
  return (
    <section id={section.id}>
      <PageHeader title={section.heading} intro={section.intro} />
      <ol className="relative ml-1.5 border-l border-border">
        {section.cards.map((c) => (
          <li key={c.title} className="relative pb-12 pl-7 last:pb-2">
            <span aria-hidden className="absolute -left-[5px] top-[0.55rem] h-2.5 w-2.5 rounded-full border-2 border-accent bg-bg" />
            <Reveal>
              <div className={`grid gap-5 ${c.media?.type === 'image' ? 'md:grid-cols-[1fr_180px]' : ''}`}>
                <div>
                  {c.dateRange && (
                    <p className="font-mono text-xs uppercase tracking-wide text-text-faint">{c.dateRange}</p>
                  )}
                  <h2 className="text-[1.25rem]">{c.title}</h2>
                  {c.body && (
                    <p className="mt-2">
                      <TextWithLink text={c.body} link={c.bodyLink} />
                    </p>
                  )}
                </div>
                {c.media?.type === 'image' && (
                  <LightboxImage
                    src={asset(c.media.src)}
                    alt={c.media.alt}
                    className="aspect-[4/3] w-full rounded-sm border border-border object-cover"
                  />
                )}
              </div>
              {c.media?.type === 'slideshow' && (
                <div className="mt-5 max-w-xl">
                  <Slideshow images={c.media.images} feature />
                </div>
              )}
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
