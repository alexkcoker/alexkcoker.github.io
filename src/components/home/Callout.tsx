import { callout } from '@/data/content';
import { asset } from '@/lib/asset';

/** Highlighted note on the home page, driven by `callout` in content.ts. Off unless enabled. */
export default function Callout() {
  if (!callout.enabled || !callout.text) return null;
  const href = callout.button?.href;
  return (
    <aside className="rounded border-l-[3px] border-accent bg-accent-soft px-5 py-4">
      <p className="text-text-primary">{callout.text}</p>
      {callout.button && href && (
        <a
          href={href.startsWith('/') ? asset(href) : href}
          className="mt-3 inline-block rounded-sm bg-accent px-3.5 py-1.5 text-sm font-medium text-paper transition-opacity duration-fast hover:opacity-90"
        >
          {callout.button.label}
        </a>
      )}
    </aside>
  );
}
