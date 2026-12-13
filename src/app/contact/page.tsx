import { CvIcon, GitHubIcon, LinkedInIcon, MailIcon } from '@/components/Icons';
import ObfuscatedEmail from '@/components/ObfuscatedEmail';
import { PageHeader } from '@/components/Section';
import { contact } from '@/data/content';
import { asset } from '@/lib/asset';
import { pageMetadata } from '@/lib/metadata';

export const metadata = pageMetadata('Contact', 'Email, GitHub, LinkedIn and CV for Alex Coker.');

const row = 'grid grid-cols-[1.25rem_4.5rem_minmax(0,1fr)] items-center gap-x-3 py-3 md:grid-cols-[1.25rem_6rem_minmax(0,1fr)]';
const label = 'font-mono text-xs uppercase tracking-wide text-text-faint';

export default function ContactPage() {
  return (
    <>
      <PageHeader title="Contact" intro="Email is the best way to reach me." />
      {/* Shown only once content.ts has it (see the TODO there). */}
      {contact.openTo && <p className="-mt-6 mb-10 text-text-primary">{contact.openTo}</p>}
      <ul className="max-w-xl divide-y divide-border border-y border-border">
        <li className={row}>
          <MailIcon className="h-[18px] w-[18px] text-text-faint" />
          <span className={label}>Email</span>
          <ObfuscatedEmail user={contact.emailUser} domain={contact.emailDomain} className="link w-fit break-all" />
        </li>
        <li className={row}>
          <GitHubIcon className="h-[18px] w-[18px] text-text-faint" />
          <span className={label}>GitHub</span>
          <a href={contact.github} target="_blank" rel="noopener noreferrer" className="link w-fit break-all">
            {contact.github.replace(/^https:\/\//, '')}
          </a>
        </li>
        <li className={row}>
          <LinkedInIcon className="h-[18px] w-[18px] text-text-faint" />
          <span className={label}>LinkedIn</span>
          <a href={contact.linkedin} target="_blank" rel="noopener noreferrer" className="link w-fit break-all">
            {contact.linkedin.replace(/^https:\/\//, '')}
          </a>
        </li>
        <li className={row}>
          <CvIcon className="h-[18px] w-[18px] text-text-faint" />
          <span className={label}>CV</span>
          <a href={asset(contact.cvPath)} target="_blank" rel="noopener noreferrer" className="link w-fit">
            Download (PDF)
          </a>
        </li>
      </ul>
    </>
  );
}
