/** Frames that may wait to be drawn. A phone with more of them falls behind. */
const MOST_WAITING = 15;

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

interface Pace {
  /** When the last frame was drawn. */
  last: number;
  /** Milliseconds between two frames, at least. */
  step: number;
  /** Whether the phone still has to say that it is done. */
  isAsked: boolean;
  /** Frames since it was asked, or since it answered. */
  waiting: number;
}

const lab: any = globalThis;

function isBehind({ waiting }: Pace): boolean {
  if (lab.__patient) {
    return waiting >= 1;
  }
  return waiting >= MOST_WAITING;
}

function isDue(pace: Pace, now: number): boolean {
  return now - pace.last >= pace.step && !(pace.isAsked && isBehind(pace));
}

/** Why there is nothing more to draw after an answer, if that is so. */
function endOf(pace: Pace, sight: Sight): 'slow' | 'gone' | null {
  if (sight === 'gone') {
    return 'gone';
  }
  return !lab.__patient && isBehind(pace) && pace.step === HALF ? 'slow' : null;
}

function answered(pace: Pace): Pace {
  if (lab.__patient) {
    return { ...pace, isAsked: false, waiting: BETWEEN };
  }
  return isBehind(pace)
    ? { ...pace, isAsked: false, waiting: BETWEEN, step: HALF }
    : { ...pace, isAsked: false, waiting: 0 };
}

function isToAsk({ isAsked, waiting }: Pace): boolean {
  return !isAsked && waiting >= BETWEEN;
}

/** Draws frame after frame, until it is told to stop. What an app asks of OpenGL waits in a line
 *  with no end, so a phone that is too slow would show each frame later than the one before it, and
 *  hang. Here it draws half as many, and then none. */
export function play({ draw, drawn, giveUp }: Show): () => void {
  let pace: Pace = { last: 0, step: WHOLE, isAsked: false, waiting: BETWEEN };
  let frame = 0;
  lab.__plays = (lab.__plays ?? 0) + 1;

  const stop = () => cancelAnimationFrame(frame);
  const hear = (sight: Sight) => {
    const end = endOf(pace, sight);
    if (end) {
      stop();
      giveUp(end);
      return;
    }
    pace = answered(pace);
  };
  const next = (now: number) => {
    frame = requestAnimationFrame(next);
    if (!isDue(pace, now)) {
      return;
    }
    draw(Math.min((now - pace.last) / 1000, LEAP));
    pace = { ...pace, last: now, waiting: pace.waiting + 1 };
    if (isToAsk(pace)) {
      pace = { ...pace, isAsked: true, waiting: 0 };
      void drawn().then(hear);
    }
  };
  frame = requestAnimationFrame(next);
  return stop;
}
