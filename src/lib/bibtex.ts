import type { Publication } from '@/data/content';

/**
 * BibTeX for a publication, built only from fields in content.ts (no venue
 * details are invented). A preprint is an @misc with its arXiv eprint, which
 * is how arXiv itself exports entries; the venue/review status is not put in
 * the entry, so a citation can never claim an acceptance.
 */
export function toBibtex(p: Publication): string {
  const names = p.authors.map((a) => {
    const parts = a.name.trim().split(/\s+/);
    const last = parts.pop() ?? '';
    return parts.length ? `${last}, ${parts.join(' ')}` : last;
  });
  const firstLast = (p.authors[0]?.name.trim().split(/\s+/).pop() ?? 'anon').toLowerCase();
  const firstWord =
    p.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .split(/[\s-]+/)
      .find((w) => w.length > 2) ?? 'paper';
  const fields: [string, string][] = [
    // Double braces keep capitalization (MPPI, etc.) as written.
    ['title', `{${p.title}}`],
    ['author', names.join(' and ')],
    ['year', String(p.year)],
  ];
  if (p.arxiv) {
    fields.push(['eprint', p.arxiv], ['archivePrefix', 'arXiv'], ['url', `https://arxiv.org/abs/${p.arxiv}`]);
  }
  const width = Math.max(...fields.map(([k]) => k.length));
  const body = fields.map(([k, v]) => `  ${k.padEnd(width)} = {${v}}`).join(',\n');
  return `@misc{${firstLast}${p.year}${firstWord},\n${body}\n}`;
}
