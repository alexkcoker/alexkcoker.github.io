import AwardsTimeline from '@/components/AwardsTimeline';
import { awards } from '@/data/content';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata(
  'Awards',
  'Awards and accomplishments: the Sandia Thunderbird Intern Award, the UNM Pitch Contest and the Lobo Hackathon.',
);

export default function AwardsPage() {
  return <AwardsTimeline section={awards} />;
}
