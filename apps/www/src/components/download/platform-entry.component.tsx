import type { ReactNode } from 'react';
import { Disclosure } from '#site/components/download/disclosure.component';
import { m } from '#site/paraglide/messages';

export interface PlatformEntryProps {
  id?: string;
  heading?: 'h2' | 'h3';
  name: string;
  description: string;
  badge?: string;
  children: ReactNode;
  help?: ReactNode;
}

/** The app for one device: what it is, how to get it, and the steps folded under it. */
export function PlatformEntry({
  id,
  heading: Heading = 'h3',
  name,
  description,
  badge,
  children,
  help,
}: Readonly<PlatformEntryProps>) {
  return (
    <article id={id} className="p-6 sm:p-10">
      <Heading className="text-[clamp(1.9rem,3.4vw,2.75rem)] font-extrabold leading-none tracking-[-0.035em]">
        {m.download_title_prefix()} {name}
      </Heading>
      <p className="mt-4 max-w-xl text-pretty leading-relaxed text-muted">{description}</p>
      {badge && <p className="mt-2 text-sm text-muted">{badge}</p>}
      <div className="mt-8 max-w-md space-y-3">{children}</div>
      {help && (
        <div className="mt-8 max-w-xl">
          <Disclosure label={m.download_install_help()}>{help}</Disclosure>
        </div>
      )}
    </article>
  );
}
