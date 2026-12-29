import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { LENGTH, OPENS, RESTS } from '#ui/lib/brand/light/score';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { useAfter } from './after.hook';
import type { Heard } from './intro-sound';
import { useIntroSound } from './intro-sound.hook';
import { usePageShown } from './page-shown.hook';

/** How long a splash may take to go, then the film to be there, and a page to be seen. */
const GIVE_UP_MS = 4000;
const HIDDEN_MS = 16_000;

/** How long the film waits for its sound before it begins without. */
const DEAF_MS = 400;

/** How far the sound may be from the film, in seconds. */
const APART = 0.12;

/** How long the app has to be ready for before the wheel opens onto it, and how long it is waited for. */
const SETTLE_MS = 400;
const PATIENCE_MS = 12_000;

/** How long a film that began may take to be on screen. */
const SEEN_MS = 300;

/** How much longer than the film its end may take. */
const SLACK_MS = 1500;

export interface IntroRunParams {
  isAppReady: boolean;
  /** The splash is gone, and the film is being made ready. */
  isAlone: boolean;
  /** All of the film is there, and not only its end. */
  isWhole: boolean;
  /** All of it began. */
  onWhole: () => void;
  onDone: () => void;
}

export interface IntroRun {
  /** When the film began, in milliseconds since 1970. */
  begun: number | null;
  /** The film is on screen, and hides the app by itself. */
  isSeen: boolean;
  mayEnd: boolean;
  /** The film can begin. */
  isLoaded: () => void;
  skip: () => void;
  /** A touch: it lets a browser play the sound, and skips the intro from then on. */
  press: () => void;
  done: () => void;
}

const secondsSince = (begun: number) => (Date.now() - begun) / 1000;

function useOnce(run: () => void): () => void {
  const ran = useRef(false);
  return () => {
    if (!ran.current) {
      ran.current = true;
      run();
    }
  };
}

const begunFor = (seconds: number) => Date.now() - seconds * 1000;

/** When the film began: as soon as its sound is heard, or without it if it is not. Its end alone has no sound. */
function useBeginning({
  isLoaded,
  isWhole,
  onWhole,
}: Pick<IntroRunParams, 'isWhole' | 'onWhole'> & { isLoaded: boolean }) {
  const [begun, setBegun] = useState<number | null>(null);
  const hear: Heard = (seconds, seek) => {
    if (begun === null) {
      setBegun(begunFor(seconds));
    } else if (Math.abs(secondsSince(begun) - seconds) > APART) {
      seek(secondsSince(begun));
    }
  };
  const sound = useIntroSound(hear, { isSilent: !isWhole });
  const play = useEffectEvent(sound.play);
  const [waits, from] = isWhole ? [DEAF_MS, 0] : [0, RESTS];
  useEffect(() => {
    if (isLoaded && isWhole) {
      play();
    }
  }, [isLoaded, isWhole]);
  useAfter({ ms: waits, while: isLoaded && begun === null }, () => setBegun(begunFor(from)));
  useAfter({ ms: 0, while: begun !== null && isWhole }, onWhole);
  return { begun, setBegun, sound };
}

/** Plays the intro once, from when its film is there to when the app is. */
export function useIntroRun(params: IntroRunParams): IntroRun {
  const { isAppReady, isAlone, onDone } = params;
  const [isThere, setIsThere] = useState(false);
  const [isSeen, setIsSeen] = useState(false);
  const [mayEnd, setMayEnd] = useState(false);
  const isShown = usePageShown();
  const { begun, setBegun, sound } = useBeginning({ ...params, isLoaded: isThere && isShown });
  const done = useOnce(onDone);
  const letEnd = () => setMayEnd(true);
  const hasBegun = begun !== null;

  useAfter({ ms: 0, while: useReducedMotion() }, done);
  useAfter({ ms: SEEN_MS, while: hasBegun }, () => setIsSeen(true));
  useAfter({ ms: GIVE_UP_MS, while: !isAlone }, done);
  useAfter({ ms: GIVE_UP_MS, while: isAlone && !isThere }, done);
  useAfter({ ms: HIDDEN_MS, while: !isShown }, done);
  useAfter({ ms: SETTLE_MS, while: isAppReady }, letEnd);
  useAfter({ ms: PATIENCE_MS, while: hasBegun }, letEnd);
  useAfter({ ms: LENGTH * 1000 + SLACK_MS, while: mayEnd && hasBegun }, done);

  const skip = () => {
    if (begun === null) {
      done();
    } else if (secondsSince(begun) < RESTS) {
      sound.fade();
      setBegun(begunFor(OPENS));
    }
  };
  const press = sound.isRefused ? sound.play : skip;
  return { begun, isSeen, mayEnd, isLoaded: () => setIsThere(true), skip, press, done };
}
