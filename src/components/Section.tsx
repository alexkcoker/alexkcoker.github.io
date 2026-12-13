import type { Section as SectionData } from '@/data/content';
import Card from './Card';
import Reveal from './Reveal';

/**
 * A titled section: heading, optional intro, then its entries separated by
 * thin dividers (no boxes).
 *
 * `headingAs="h1"` is for a section that is a whole page (/research, ...);
 * entry titles then become h2 so the outline doesn't skip a level.
 */
export default function Section({
  section,
  headingAs: Heading = 'h2',
}: {
  section: SectionData;
  headingAs?: 'h1' | 'h2';
}) {
  const isPage = Heading === 'h1';
  return (
    <section id={section.id}>
      <PageHeader as={Heading} title={section.heading} intro={section.intro} small={!isPage} />
      <div className="flex flex-col divide-y divide-border">
        {section.cards.map((card, i) => (
          <Reveal key={card.title ?? `${section.id}-${i}`} className="py-12 first:pt-0">
            <Card item={card} titleAs={isPage ? 'h2' : 'h3'} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Page or section heading with an optional lead paragraph. */
export function PageHeader({
  as: Heading = 'h1',
  title,
  intro,
  small = false,
}: {
  as?: 'h1' | 'h2';
  title: string;
  intro?: string;
  small?: boolean;
}) {
  return (
    <header className="mb-12">
      <Heading className={small ? 'text-[1.6rem]' : 'text-[2.1rem] md:text-[2.5rem]'}>{title}</Heading>
      {intro && <p className="mt-3 text-[1.05rem]">{intro}</p>}
    </header>
  );
}
