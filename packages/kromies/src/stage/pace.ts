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

/** Told why the drawing ended: the phone is too slow for it, took the view away, or could not draw
 *  a frame, with what it said then. */
export type GiveUp = (why: 'slow' | 'gone' | 'broken', cause?: unknown) => void;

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

function isBehind({ waiting }: Pace): boolean {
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
  return isBehind(pace) && pace.step === HALF ? 'slow' : null;
}

function answered(pace: Pace): Pace {
  return isBehind(pace)
    ? { ...pace, isAsked: false, waiting: BETWEEN, step: HALF }
    : { ...pace, isAsked: false, waiting: 0 };
}

function isToAsk({ isAsked, waiting }: Pace): boolean {
  return !isAsked && waiting >= BETWEEN;
}

function eachFrame(onFrame: (now: number) => void, onBroken: (cause: unknown) => void): () => void {
  const next = (now: number) => {
    frame = requestAnimationFrame(next);
    try {
      onFrame(now);
    } catch (cause) {
      stop();
      onBroken(cause);
    }
  };
  let frame = requestAnimationFrame(next);
  const stop = () => cancelAnimationFrame(frame);
  return stop;
}

/** Draws frame after frame, until it is told to stop. What an app asks of OpenGL waits in a line
 *  with no end, so a phone that is too slow would show each frame later than the one before it, and
 *  hang. Here it draws half as many, and then none. */
export function play({ draw, drawn, giveUp }: Show): () => void {
  let pace: Pace = { last: 0, step: WHOLE, isAsked: false, waiting: BETWEEN };

  const show = (now: number) => {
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
  const stop = eachFrame(show, (cause) => giveUp('broken', cause));
  const hear = (sight: Sight) => {
    const end = endOf(pace, sight);
    if (end) {
      stop();
      giveUp(end);
      return;
    }
    pace = answered(pace);
  };
  return stop;
}
