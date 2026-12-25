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

interface Show {
  /** Asks for the picture as it is so many seconds later. */
  draw: (seconds: number) => void;
  /** Resolves once everything asked for is drawn. */
  drawn: () => Promise<void>;
  giveUp: (why: Error) => void;
}

/** Draws frame after frame, until it is told to stop. What an app asks of OpenGL waits in a line
 *  with no end, so a phone that is too slow would show each frame later than the one before it, and
 *  hang. Here it draws half as many, and then none. */
export function play({ draw, drawn, giveUp }: Show): () => void {
  const MOST_WAITING = lab.__patient ? PATIENT_WAITING : 15;
  let [frame, last, step] = [0, 0, WHOLE];
  let [asked, waiting] = [false, BETWEEN - 1];

  const answer = () => {
    const late = waiting >= MOST_WAITING;
    [asked, waiting] = [false, late ? BETWEEN - 1 : 0];
    lab.__lab?.('answer', { late, step });
    if (lab.__patient) {
      waiting = BETWEEN - 1;
      return;
    }
    if (late && step === HALF) {
      giveUp(new Error('this phone is too slow to draw it'));
    }
    step = late ? HALF : step;
  };
  const ask = () => {
    [asked, waiting] = [true, 0];
    drawn().then(answer, giveUp);
  };
  const next = (now: number) => {
    frame = requestAnimationFrame(next);
    if (now - last < step || (asked && waiting >= MOST_WAITING)) {
      return;
    }
    draw(Math.min((now - last) / 1000, LEAP));
    [last, waiting] = [now, waiting + 1];
    if (!asked && waiting >= BETWEEN) {
      ask();
    }
  };
  frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
}
