import type { Metadata } from 'next';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import Section from '@/components/Section';
import { hero, otherProjects } from '@/data/content';
import { asset } from '@/lib/asset';

const title = `${otherProjects.heading} — ${hero.name}`;
const description =
  otherProjects.intro ?? `Independent projects by ${hero.name}.`;

// Page metadata merges shallowly over layout.tsx, so `openGraph` and `twitter`
// are restated in full here; setting only their titles would drop the OG image.
export const metadata: Metadata = {
  title,
  description,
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

export default function ProjectsPage() {
  return (
    <>
      <Nav />

      <main className="mx-auto max-w-[1100px] px-6 py-20">
        {/* Plain <a> on purpose, see the MoreLink comment in Section.tsx. */}
        <a href={asset('')} className="link mb-8 inline-block text-sm">
          ← Back to home
        </a>
        <Section section={otherProjects} headingAs="h1" />
      </main>

      <Footer />
    </>
  );
}
