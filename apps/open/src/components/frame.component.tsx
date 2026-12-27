import { site } from '@kromatv/site-meta';
import type { ReactNode } from 'react';
import kromie from '#open/assets/kromie.webp';
import lockup from '#open/assets/lockup.svg';

export interface FrameProps {
  title: string;
  lead: string;
  children: ReactNode;
}

export function Frame({ title, lead, children }: Readonly<FrameProps>) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-[27rem] flex-col items-center px-6 py-6 text-center">
      <a href={site.url} className="rounded-sm">
        <img src={lockup} alt={site.name} className="h-6 w-auto" />
      </a>
      <div className="my-auto flex w-full flex-col items-center py-6">
        <img
          src={kromie}
          alt=""
          width={400}
          height={400}
          className="size-24 rounded-full tall:size-32"
        />
        <h1 className="title mt-5 tall:mt-7">{title}</h1>
        <p className="mt-3 text-pretty text-lg leading-relaxed text-muted">{lead}</p>
        {children}
      </div>
    </main>
  );
}
