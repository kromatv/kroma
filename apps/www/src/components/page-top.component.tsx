import type { ReactNode } from 'react';
import { Container } from '#site/components/container.component';
import { Lead, PageTitle } from '#site/components/title.component';

export interface PageTopProps {
  title: string;
  lead: ReactNode;
  children?: ReactNode;
}

/** The top of a page: its name, and what a reader finds under it. */
export function PageTop({ title, lead, children }: Readonly<PageTopProps>) {
  return (
    <header className="pb-10 pt-14 sm:pb-14 sm:pt-24">
      <Container>
        <PageTitle>{title}</PageTitle>
        <Lead className="mt-6 max-w-[42rem] sm:mt-8 sm:text-xl">{lead}</Lead>
        {children}
      </Container>
    </header>
  );
}
