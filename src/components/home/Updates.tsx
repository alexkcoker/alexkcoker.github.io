import { updates } from '@/data/content';
import TextWithLink from '../TextWithLink';

const SHOWN = 5;

type Update = (typeof updates)[number];

function Row({ u }: { u: Update }) {
  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-x-4 py-2 md:grid-cols-[6.5rem_1fr]">
      <span className="pt-[0.2rem] font-mono text-xs uppercase tracking-wide text-text-faint">{u.date}</span>
      <span className="text-text-secondary">
        <TextWithLink text={u.text} link={u.inlineLink} />
        {u.url && (
          <>
            {' '}
            <a href={u.url} target="_blank" rel="noopener noreferrer" className="link">
              {u.linkLabel ?? 'Learn more'}
            </a>
          </>
        )}
      </span>
    </li>
  );
}

/**
 * Compact news list: dates in a fixed mono column, newest first. Only the
 * newest five show; any older ones fold into a native <details>, which needs
 * no JavaScript and is keyboard/screen-reader accessible as-is.
 */
export default function Updates() {
  if (updates.length === 0) return null;
  const recent = updates.slice(0, SHOWN);
  const older = updates.slice(SHOWN);
  return (
    <section id="updates" aria-labelledby="updates-heading">
      <h2 id="updates-heading" className="mb-3 text-[1.35rem]">
        Recent updates
      </h2>
      <ul className="divide-y divide-border border-y border-border">
        {recent.map((u) => (
          <Row key={`${u.date}-${u.text}`} u={u} />
        ))}
      </ul>
      {older.length > 0 && (
        <details className="group mt-2">
          <summary className="link inline-block cursor-pointer list-none text-sm">
            <span className="group-open:hidden">See all updates ({updates.length})</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <ul className="divide-y divide-border border-b border-border">
            {older.map((u) => (
              <Row key={`${u.date}-${u.text}`} u={u} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
