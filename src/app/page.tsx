import CbfSandbox from '@/components/CbfSandbox';
import Callout from '@/components/home/Callout';
import HashRedirect from '@/components/home/HashRedirect';
import Updates from '@/components/home/Updates';
import { about, hero, playground } from '@/data/content';

/**
 * Home: bio, optional callout, recent updates, then the CBF sandbox. Every
 * other section has its own page; HashRedirect forwards old /#section links.
 */
export default function Home() {
  return (
    <>
      <HashRedirect />
      {/* The visible name is in the sidebar / top bar; this keeps one h1 per page. */}
      <h1 className="sr-only">{hero.name}</h1>

      <div className="flex flex-col gap-10">
        <p className="text-[1.08rem] leading-relaxed text-text-primary">{about.bio}</p>
        <Callout />
        <Updates />
      </div>

      <section id={playground.id} aria-labelledby="playground-heading" className="mt-14">
        <h2 id="playground-heading" className="text-[1.6rem]">
          {playground.heading}
        </h2>
        <p className="mt-2">{playground.intro}</p>
        <p className="mb-6 mt-2 text-sm italic text-text-faint">{playground.disclaimer}</p>
        <CbfSandbox />
      </section>
    </>
  );
}
