import { PageHeader } from '@/components/Section';
import PublicationList from '@/components/pubs/PublicationList';
import { publications } from '@/data/content';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata(
  'Publications',
  'Papers and preprints on safe, sampling-based control with control barrier functions.',
);

export default function PublicationsPage() {
  return (
    <>
      <PageHeader title="Publications" />
      <PublicationList items={publications} />
    </>
  );
}
