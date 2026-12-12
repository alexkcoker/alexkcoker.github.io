'use client';

import { useIsClient } from '@/lib/useIsClient';

/**
 * Renders "user [at] domain" in the static HTML (so scrapers regexing for a
 * plain email address don't find one in the prerendered page), then upgrades
 * to a real, copy-pasteable mailto: link once mounted in the browser.
 */
export default function ObfuscatedEmail({
  user,
  domain,
  className,
}: {
  user: string;
  domain: string;
  className?: string;
}) {
  const ready = useIsClient();

  if (!ready) {
    return (
      <span className={className}>
        {user} [at] {domain}
      </span>
    );
  }

  const email = `${user}@${domain}`;
  return (
    <a href={`mailto:${email}`} className={className}>
      {email}
    </a>
  );
}
