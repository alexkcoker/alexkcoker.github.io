'use client';

import type { ReactNode } from 'react';
import { useIsClient } from '@/lib/useIsClient';

/**
 * Renders "user [at] domain" in the static HTML (so scrapers regexing for a
 * plain email address don't find one in the prerendered page), then upgrades
 * to a real, copy-pasteable mailto: link once mounted in the browser.
 *
 * With `children` (e.g. an icon), those are shown instead of the address and
 * the address becomes the link's accessible name.
 */
export default function ObfuscatedEmail({
  user,
  domain,
  className,
  children,
}: {
  user: string;
  domain: string;
  className?: string;
  children?: ReactNode;
}) {
  const ready = useIsClient();
  const masked = `${user} [at] ${domain}`;

  if (!ready) {
    return children ? (
      <span className={className} title={masked}>
        {children}
        <span className="sr-only">Email: {masked}</span>
      </span>
    ) : (
      <span className={className}>{masked}</span>
    );
  }

  const email = `${user}@${domain}`;
  return (
    <a
      href={`mailto:${email}`}
      className={className}
      aria-label={children ? `Email ${email}` : undefined}
      title={children ? email : undefined}
    >
      {children ?? email}
    </a>
  );
}
