'use client';

import { useEffect } from 'react';
import { asset } from '@/lib/asset';
import { LEGACY_HASHES } from '@/lib/site';

/**
 * The site used to be one page, so shared links look like /#research. On
 * the home page, send those to the section's own page. replace() keeps the
 * dead anchor out of the back-button history.
 */
export default function HashRedirect() {
  useEffect(() => {
    const target = LEGACY_HASHES[window.location.hash];
    if (target) window.location.replace(asset(target));
  }, []);
  return null;
}
