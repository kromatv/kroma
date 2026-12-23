import type { ReactNode } from 'react';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import { Kromie, type KromieProps } from '#site/components/kromie.component';
import { Lead, PageTitle } from '#site/components/title.component';

export interface LitTopProps {
  title: string;
  lead: ReactNode;
  kromie: KromieProps['does'];
  children?: ReactNode;
}

/** The top of a page in the dark room: its name, and a Kromie with the beams of the KROMA intro behind it. */
export function LitTop({ title, lead, kromie, children }: Readonly<LitTopProps>) {
  const { canvas, lamp, words } = useBeams();
  return (
    <header className="stage-top relative isolate overflow-hidden">
      <BeamCanvas canvas={canvas} />
      <Container className="grid items-center gap-x-8 gap-y-4 pb-12 pt-12 sm:grid-cols-[minmax(0,1fr)_14rem] sm:pb-16 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={words} className="max-w-[48rem]">
          <PageTitle>{title}</PageTitle>
          <Lead className="mt-6 max-w-[40rem] text-text sm:mt-8 sm:text-xl">{lead}</Lead>
          {children}
        </div>
        <div className="relative mx-auto w-44 sm:w-full">
          <span ref={lamp} className="absolute start-1/2 top-[56%]" />
          <Kromie does={kromie} className="w-full" />
        </div>
      </Container>
    </header>
  );
}
