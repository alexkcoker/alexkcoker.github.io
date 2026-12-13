import Section from '@/components/Section';
import { outreach } from '@/data/content';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata(
  'Outreach',
  'STEM outreach: a planned lab-visit program for high-school students and volunteering with GearMasters.',
);

export default function OutreachPage() {
  return <Section section={outreach} headingAs="h1" />;
}
