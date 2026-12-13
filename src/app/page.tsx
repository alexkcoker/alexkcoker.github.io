import Section from '@/components/Section';
import About from '@/components/About';
import Nav from '@/components/Nav';
import Footer from '@/components/Footer';
import CbfSandbox from '@/components/CbfSandbox';
import Reveal from '@/components/Reveal';
import { hero, playground, sections } from '@/data/content';

export default function Home() {
  return (
    <>
      <Nav />

      <main className="mx-auto max-w-[1100px] px-6 py-20">
        {/* ================= HERO ================= */}
        <section className="mb-16">
          <h1 className="mb-3 text-[2rem] font-bold md:text-[2.5rem]">
            {hero.name}
          </h1>
          <p className="max-w-prose text-text-secondary">{hero.tagline}</p>
        </section>

        {/* ================= ABOUT ================= */}
        <About />

        {/* ================= PLAYGROUND ================= */}
        <section id={playground.id} className="mb-24">
          <h2 className="mb-3 text-[1.75rem] font-semibold">{playground.heading}</h2>
          <p className="mb-2 max-w-prose text-text-secondary">{playground.intro}</p>
          <p className="mb-8 max-w-prose text-sm italic text-text-secondary">
            {playground.disclaimer}
          </p>
          <Reveal>
            <CbfSandbox />
          </Reveal>
        </section>

        {/* ================= CONTENT SECTIONS ================= */}
        {sections.map((section) => (
          <Section key={section.id} section={section} />
        ))}
      </main>

      <Footer />
    </>
  );
}
