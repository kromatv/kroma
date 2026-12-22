import type { ReactNode } from 'react';
import { Container } from '#site/components/container.component';
import { Lead, PageTitle } from '#site/components/title.component';

export interface PageShellProps {
  title: string;
  intro: ReactNode;
  updated?: string;
  children: ReactNode;
}

/** A page that is read from top to bottom, in one column. */
export function PageShell({ title, intro, updated, children }: Readonly<PageShellProps>) {
  return (
    <Container size="prose">
      <article className="pb-20 pt-14 sm:pb-28 sm:pt-24">
        <header>
          <PageTitle className="text-[clamp(2.5rem,5.4vw,4rem)]">{title}</PageTitle>
          {updated && <p className="mt-5 text-sm text-muted">{updated}</p>}
          <Lead className="mt-6 sm:text-xl">{intro}</Lead>
        </header>
        {children}
      </article>
    </Container>
  );
}
