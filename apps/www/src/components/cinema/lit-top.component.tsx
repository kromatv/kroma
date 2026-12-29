import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import type { CSSProperties, ReactNode } from 'react';
import { BeamCanvas } from '#site/components/cinema/beam-canvas.component';
import { useBeams } from '#site/components/cinema/use-beams.hook';
import { Container } from '#site/components/container.component';
import { HeroTitle, Lead } from '#site/components/title.component';

export interface LitTopProps {
  title: string;
  lead: ReactNode;
  /** What it is lit by: one colour of the ring, counted from the top. */
  color: number;
  /** Who stands in the light. */
  kromie: ReactNode;
  /** For a page whose own things have to be seen on the first screen. */
  isShort?: boolean;
  children?: ReactNode;
}

function Words({
  title,
  lead,
  children,
}: Readonly<Pick<LitTopProps, 'title' | 'lead' | 'children'>>) {
  return (
    <>
      <HeroTitle>{title}</HeroTitle>
      <Lead className="mt-5 max-w-[36rem] text-text max-md:mx-auto sm:mt-8 sm:text-xl">{lead}</Lead>
      {children}
    </>
  );
}

/** The top of a page in the dark room: its name, and a Kromie with the beams of the KROMA intro behind it. */
export function LitTop({ color, kromie, isShort = false, ...page }: Readonly<LitTopProps>) {
  const { canvas, lamp, words } = useBeams(color);
  const room: CSSProperties & Record<'--room', string | undefined> = {
    '--room': WHEEL_COLORS[color],
  };
  return (
    <header
      className={`stage-top lit-top ${isShort ? 'lit-top-short' : ''}`.trimEnd()}
      style={room}
    >
      <BeamCanvas canvas={canvas} />
      <Container className="lit-top-row">
        <div ref={words} className="lit-top-words">
          <Words {...page} />
        </div>
        <div className="lit-top-kromie">
          <span ref={lamp} className="absolute start-1/2 top-[54%]" />
          {kromie}
        </div>
      </Container>
    </header>
  );
}
