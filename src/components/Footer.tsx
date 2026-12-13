import { hero } from '@/data/content';

/**
 * Quiet footer under the main column. Contact links live in the sidebar (and
 * on /contact), so this only carries the name and the build-time
 * "last updated" stamp.
 */
export default function Footer() {
  const lastUpdated = process.env.NEXT_PUBLIC_LAST_UPDATED;
  return (
    <footer className="mt-24 border-t border-border pt-6 font-mono text-xs text-text-faint">
      © {hero.name}
      {lastUpdated && <> · Last updated {lastUpdated}</>}
    </footer>
  );
}
