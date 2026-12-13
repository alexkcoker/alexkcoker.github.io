/**
 * The site's pages, in nav order. Hrefs carry the trailing slash that
 * `trailingSlash: true` (next.config.mjs) exports routes with, and always go
 * through asset() when rendered so they pick up the basePath.
 */
export const NAV: { label: string; href: string }[] = [
  { label: 'Home', href: '/' },
  { label: 'Research', href: '/research/' },
  { label: 'Publications', href: '/publications/' },
  { label: 'Projects', href: '/projects/' },
  { label: 'Awards', href: '/awards/' },
  { label: 'Outreach', href: '/outreach/' },
  { label: 'Contact', href: '/contact/' },
];

/** Normalizes a pathname (or nav href) to compare routes: no trailing slash, "/" for home. */
export function routeKey(path: string): string {
  return path.replace(/\/+$/, '') || '/';
}

/**
 * Old one-page anchors -> new pages, so shared links like /#research keep
 * working (see HashRedirect on the home page).
 */
export const LEGACY_HASHES: Record<string, string> = {
  '#research': '/research/',
  '#publications': '/publications/',
  '#projects': '/projects/',
  '#awards': '/awards/',
  '#outreach': '/outreach/',
};
