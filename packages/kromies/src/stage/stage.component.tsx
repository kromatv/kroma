import { type ReactNode, Suspense, useReducer } from 'react';
import { Arrival } from './arrival.component';
import { ArrivedContext } from './arrived.context';
import { Boundary } from './boundary';
import { Framed } from './framed.component';
import { Lights } from './lights.component';
import { Row } from './row.component';
import { Theatre } from './theatre.component';

export interface StageProps {
  /** What a screen reader is told the picture is. Left out, the picture is decoration. */
  label?: string;
  /** Drawn until the Kromies are there, and where there is no WebGL 2: a picture of the same thing. */
  fallback?: ReactNode;
  /** Holds the picture as it is, for a page that is open behind another one. */
  paused?: boolean;
  /** For a web page. In an app the stage fills the view it is written in. */
  className?: string;
  /** The <Kromie.Root>s, side by side in the order they are written. */
  children: ReactNode;
}

/** The one canvas that several Kromies share. It stops drawing while it is off the screen, and
 *  holds still for a reader who asked for less motion. */
export function Stage({ fallback = null, children, ...theatre }: Readonly<StageProps>) {
  const [shown, arrive] = useReducer(() => {
    const lab: any = globalThis;
    lab.__lab?.('shown', {});
    return 1;
  }, 0);

  return (
    <Boundary fallback={fallback}>
      <Theatre {...theatre} fallback={fallback} shown={shown}>
        <Lights />
        <Framed>
          <Suspense fallback={null}>
            <ArrivedContext value={shown === 1}>
              <Row>{children}</Row>
            </ArrivedContext>
            {shown ? null : <Arrival onArrival={arrive} />}
          </Suspense>
        </Framed>
      </Theatre>
    </Boundary>
  );
}
