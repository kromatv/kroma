/** Frames that may wait to be drawn. A phone with more of them falls behind. */
const lab: any = globalThis;
const PATIENT_WAITING = 1;

/** Frames between two questions. */
const BETWEEN = 120;

/** Milliseconds from one frame to the next, at least: 60 in a second, on a faster screen too. */
const WHOLE = 12;

/** Half as many, for a phone that falls behind. */
const HALF = 30;

/** Seconds that a Kromie moves on at once, at most, after a pause. */
const LEAP = 0.1;

/** Whether what is drawn is on the screen, or the phone took the view back. */
export type Sight = 'open' | 'gone';

/** Told why the drawing ended: the phone is too slow for it, or took the view away. */
export type GiveUp = (why: 'slow' | 'gone') => void;

interface Show {
  /** Asks for the picture as it is so many seconds later. */
  draw: (seconds: number) => void;
  /** Resolves once everything asked for is drawn. */
  drawn: () => Promise<Sight>;
  giveUp: GiveUp;
}

/** Draws frame after frame, until it is told to stop. What an app asks of OpenGL waits in a line
 *  with no end, so a phone that is too slow would show each frame later than the one before it, and
 *  hang. Here it draws half as many, and then none. */
export function play({ draw, drawn, giveUp }: Show): () => void {
  const MOST_WAITING = lab.__patient ? PATIENT_WAITING : 15;
  let [frame, last, step] = [0, 0, WHOLE];
  let [asked, waiting] = [false, BETWEEN];

  const stop = () => cancelAnimationFrame(frame);
  const answer = (sight: Sight) => {
    const late = waiting >= MOST_WAITING;
    if (sight === 'gone' || (late && step === HALF)) {
      stop();
      giveUp(sight === 'gone' ? 'gone' : 'slow');
      return;
    }
    [asked, waiting] = [false, late ? BETWEEN : 0];
    lab.__lab?.('answer', { late, step });
    if (lab.__patient) {
      waiting = BETWEEN;
      return;
    }
    step = late ? HALF : step;
  };
  const next = (now: number) => {
    frame = requestAnimationFrame(next);
    if (now - last < step || (asked && waiting >= MOST_WAITING)) {
      return;
    }
    draw(Math.min((now - last) / 1000, LEAP));
    [last, waiting] = [now, waiting + 1];
    if (!asked && waiting >= BETWEEN) {
      [asked, waiting] = [true, 0];
      void drawn().then(answer);
    }
  };
  frame = requestAnimationFrame(next);
  return stop;
}
