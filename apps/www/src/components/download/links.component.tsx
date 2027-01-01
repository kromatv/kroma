import { site } from '@kromatv/site-meta';
import type { ReactNode } from 'react';

export const docs = {
  releases: `${site.repo}/releases`,
} as const;

export interface ProseLinkProps {
  href: string;
  children: ReactNode;
}

export function ProseLink({ href, children }: Readonly<ProseLinkProps>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="font-semibold text-text underline underline-offset-4"
    >
      {children}
    </a>
  );
}
