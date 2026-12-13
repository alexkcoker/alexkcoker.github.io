'use client';

import { useState } from 'react';
import { asset } from '@/lib/asset';
import Lightbox from './Lightbox';

/**
 * Image carousel with prev/next controls, matching the original `[data-slideshow]`
 * behavior: one image shown at a time, wrap-around navigation, first image active.
 *
 * `feature` mode centers each image and caps its height (good for full-width
 * galleries of mixed portrait/landscape photos); the default fills the column
 * width as in the original.
 */
export default function Slideshow({
  images,
  feature = false,
}: {
  images: { src: string; alt: string }[];
  feature?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const count = images.length;

  const go = (delta: number) => setIndex((i) => (i + delta + count) % count);

  const containerClass = feature
    ? 'relative flex items-center justify-center rounded-sm bg-surface'
    : 'relative';

  const imgClass = (active: boolean) =>
    feature
      ? `${active ? 'block' : 'hidden'} mx-auto max-h-[460px] w-auto max-w-full cursor-zoom-in rounded-sm`
      : `${active ? 'block' : 'hidden'} w-full cursor-zoom-in rounded-sm`;

  return (
    <div className={containerClass}>
      {images.map((img, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={img.src}
          src={asset(img.src)}
          alt={img.alt}
          loading="lazy"
          onClick={() => setLightboxOpen(true)}
          className={imgClass(i === index)}
        />
      ))}

      <button
        type="button"
        aria-label="Previous image"
        onClick={() => go(-1)}
        className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border bg-paper/90 text-lg leading-none text-text-primary shadow-sm transition-colors duration-fast hover:text-accent"
      >
        ‹
      </button>
      <button
        type="button"
        aria-label="Next image"
        onClick={() => go(1)}
        className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border bg-paper/90 text-lg leading-none text-text-primary shadow-sm transition-colors duration-fast hover:text-accent"
      >
        ›
      </button>

      {feature && (
        <span className="absolute bottom-2 right-2 rounded-full bg-paper/90 px-2 py-0.5 font-mono text-xs text-text-secondary">
          {index + 1} / {count}
        </span>
      )}

      {lightboxOpen && (
        <Lightbox
          src={asset(images[index].src)}
          alt={images[index].alt}
          onClose={() => setLightboxOpen(false)}
          onPrev={count > 1 ? () => go(-1) : undefined}
          onNext={count > 1 ? () => go(1) : undefined}
        />
      )}
    </div>
  );
}
