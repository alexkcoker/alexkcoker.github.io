import Section from '@/components/Section';
import { research } from '@/data/content';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata(
  'Research',
  'Control barrier function safety filters, MPPI–CBF navigation and an Agile But Safe port on the Unitree Go2, from simulation to hardware.',
);

export default function ResearchPage() {
  return <Section section={research} headingAs="h1" />;
}
