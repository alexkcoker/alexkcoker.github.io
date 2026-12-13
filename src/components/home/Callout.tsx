import { callout, contact } from '@/data/content';
import { asset } from '@/lib/asset';
import ObfuscatedEmail from '../ObfuscatedEmail';

const primary =
  'inline-block rounded-sm bg-accent px-3.5 py-1.5 text-sm font-medium text-paper transition-opacity duration-fast hover:opacity-90';
const secondary =
  'inline-block rounded-sm border border-accent px-3.5 py-1.5 text-sm font-medium text-accent transition-colors duration-fast hover:bg-paper';

/** Highlighted note on the home page, driven by `callout` in content.ts. Off unless enabled. */
export default function Callout() {
  if (!callout.enabled || !callout.text) return null;
  return (
    <aside className="rounded border-l-[3px] border-accent bg-accent-soft px-5 py-4">
      <p className="text-text-primary">{callout.text}</p>
      {callout.buttons && callout.buttons.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {callout.buttons.map((b, i) => {
            const cls = i === 0 ? primary : secondary;
            if ('email' in b) {
              return (
                <ObfuscatedEmail key={b.label} user={contact.emailUser} domain={contact.emailDomain} className={cls}>
                  {b.label}
                </ObfuscatedEmail>
              );
            }
            return (
              <a key={b.label} href={b.href.startsWith('/') ? asset(b.href) : b.href} className={cls}>
                {b.label}
              </a>
            );
          })}
        </div>
      )}
    </aside>
  );
}
