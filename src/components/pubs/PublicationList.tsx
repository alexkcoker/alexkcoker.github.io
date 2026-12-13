import type { Publication } from '@/data/content';
import { asset } from '@/lib/asset';
import { toBibtex } from '@/lib/bibtex';
import Reveal from '../Reveal';
import CopyButton from './CopyButton';

/** Publications grouped under year headings, newest year first. */
export default function PublicationList({ items }: { items: Publication[] }) {
  const years = [...new Set(items.map((p) => p.year))].sort((a, b) => b - a);
  return (
    <div className="flex flex-col gap-14">
      {years.map((year) => (
        <section key={year} aria-labelledby={`year-${year}`}>
          <h2 id={`year-${year}`} className="mb-6 border-b border-border pb-2 font-mono text-sm font-medium tracking-wide text-text-faint">
            {year}
          </h2>
          <ol className="flex flex-col gap-12">
            {items
              .filter((p) => p.year === year)
              .map((p) => (
                <li key={p.title}>
                  <Reveal>
                    <PublicationEntry p={p} />
                  </Reveal>
                </li>
              ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function PublicationEntry({ p }: { p: Publication }) {
  const bib = toBibtex(p);
  return (
    <article className={`grid gap-6 ${p.poster ? 'md:grid-cols-[160px_1fr]' : ''}`}>
      {p.poster && (
        <a href={asset(p.poster.pdf ?? p.poster.image)} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset(p.poster.image)} alt={p.poster.alt} loading="lazy" className="w-full rounded-sm border border-border" />
        </a>
      )}
      <div className="min-w-0">
        <h3 className="text-[1.25rem] leading-snug">{p.title}</h3>
        <p className="mt-2 text-sm text-text-secondary">
          {p.authors.map((a, i) => (
            <span key={a.name}>
              {i > 0 && ', '}
              <span className={a.self ? 'font-semibold text-text-primary' : undefined}>{a.name}</span>
            </span>
          ))}
        </p>
        <p className="mt-1 text-sm italic text-text-secondary">{p.venue}</p>
        <p className="mt-4">{p.abstract}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {p.links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="link font-medium">
              {l.label}
            </a>
          ))}
          {p.poster?.pdf && (
            <a href={asset(p.poster.pdf)} target="_blank" rel="noopener noreferrer" className="link font-medium">
              Poster
            </a>
          )}
        </div>
        <details className="group mt-4">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary">
            <span aria-hidden className="inline-block transition-transform duration-fast group-open:rotate-90">›</span>
            BibTeX
          </summary>
          <div className="relative mt-2 rounded-sm border border-border bg-surface">
            <div className="absolute right-2 top-2">
              <CopyButton text={bib} label="Copy BibTeX" />
            </div>
            <pre className="overflow-x-auto p-4 pr-28 font-mono text-xs leading-relaxed text-text-primary">{bib}</pre>
          </div>
        </details>
      </div>
    </article>
  );
}
