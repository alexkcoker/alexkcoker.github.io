import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import { asset } from '@/lib/asset';
import { hero } from '@/data/content';
import SiteNav from '@/components/SiteNav';
import Footer from '@/components/Footer';

// Body text.
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});
// Headings: a text serif gives the academic-homepage tone without going
// ornamental, and pairs well with Inter at body sizes.
const serif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-serif',
  display: 'swap',
});
// Dates, small labels and numeric readouts.
const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

const title = hero.name;
// Same string as the visible hero tagline (src/data/content.ts) — kept as a
// single source so the meta description and the on-page copy can't describe
// two different people again (this replaced an old "Physics student" framing
// that contradicted the CV).
const description = hero.tagline;

export const metadata: Metadata = {
  title,
  description,
  authors: [{ name: 'Alex Coker' }],
  // Known production URL — lets the relative OG/icon paths below resolve to
  // correct absolute URLs for link-preview crawlers regardless of basePath.
  metadataBase: new URL('https://alexkcoker.github.io/'),
  icons: {
    icon: asset('assets/favicon.ico'),
  },
  openGraph: {
    title,
    description,
    type: 'website',
    images: [
      {
        url: asset('assets/images/og-image.jpg'),
        width: 1200,
        height: 630,
        alt: 'The Unitree Go2 quadruped running the CBF safety filter in the lab.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [asset('assets/images/og-image.jpg')],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${serif.variable} ${mono.variable}`}>
        <a
          href="#main"
          className="sr-only z-50 rounded-sm bg-paper px-3 py-2 text-sm text-accent shadow-card focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Skip to content
        </a>
        <div className="mx-auto flex max-w-[1180px] flex-col md:flex-row md:px-10">
          <SiteNav />
          {/* min-w-0 lets wide children (video, canvas) shrink instead of
              forcing horizontal scroll. */}
          <div className="min-w-0 flex-1 px-5 pb-12 pt-8 md:border-l md:border-border md:pb-16 md:pl-14 md:pr-0 md:pt-16">
            <main id="main">{children}</main>
            <Footer />
          </div>
        </div>
      </body>
    </html>
  );
}
