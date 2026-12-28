import { site } from '@kromatv/site-meta';
import type { ReactNode } from 'react';
import lockup from '#demo/assets/lockup.svg';

export interface NoticeProps {
  title: string;
  lead?: string;
  children?: ReactNode;
}

/** A page of the demo with no server behind it: a title, a line, and what to do. */
export function Notice({ title, lead, children }: Readonly<NoticeProps>) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[31rem] flex-col items-center px-6 py-6 text-center">
      <a href={site.url} className="rounded-sm">
        <img src={lockup} alt={site.name} className="h-6 w-auto" />
      </a>
      <div className="my-auto flex w-full flex-col items-center py-8">
        <h1 className="title">{title}</h1>
        {lead && <p className="mt-3 text-balance text-lg text-muted leading-relaxed">{lead}</p>}
        {children}
      </div>
    </main>
  );
}
