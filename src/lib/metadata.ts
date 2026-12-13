import type { Metadata } from 'next';
import { hero } from '@/data/content';
import { asset } from '@/lib/asset';

const OG_IMAGE = {
  url: asset('assets/images/og-image.jpg'),
  width: 1200,
  height: 630,
  alt: 'The Unitree Go2 quadruped running the CBF safety filter in the lab.',
};

/**
 * Per-page metadata in the same shape as layout.tsx's. Page metadata merges
 * shallowly over the layout's, so openGraph and twitter are restated in full
 * here; setting only their titles would drop the OG image.
 */
export function pageMetadata(page: string, description: string): Metadata {
  const title = `${page} — ${hero.name}`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website', images: [OG_IMAGE] },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [OG_IMAGE.url],
    },
  };
}
