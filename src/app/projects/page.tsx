import Section from '@/components/Section';
import { otherProjects } from '@/data/content';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata(
  'Projects',
  otherProjects.intro ?? 'Independent projects outside the lab.',
);

export default function ProjectsPage() {
  return <Section section={otherProjects} headingAs="h1" />;
}
