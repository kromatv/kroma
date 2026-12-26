import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { LENGTH, OPENS, RESTS } from '#ui/lib/brand/light/score';
import { useAfter } from './after.hook';
import { useIntroSound } from './intro-sound.hook';
import { usePageShown } from './page-shown.hook';

/** How long the film may take to be there, and a page to be seen. */
const GIVE_UP_MS = 30_000;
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
  onBegin?: () => void;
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

/** When the film began: as soon as its sound is heard, or without it if it is not. */
function useBeginning({ isLoaded }: { isLoaded: boolean }) {
  const [begun, setBegun] = useState<number | null>(null);
  const sound = useIntroSound((seconds, seek) => {
    if (begun === null) {
      setBegun(Date.now() - seconds * 1000);
    } else if (Math.abs(secondsSince(begun) - seconds) > APART) {
      seek(secondsSince(begun));
    }
  });
  const play = useEffectEvent(sound.play);
  useEffect(() => {
    if (isLoaded) {
      play();
    }
  }, [isLoaded]);
  useAfter({ ms: DEAF_MS, while: isLoaded && begun === null }, () => setBegun(Date.now()));
  return { begun, setBegun, sound };
}

/** Plays the intro once, from when its film is there to when the app is. */
export function useIntroRun({ isAppReady, onBegin, onDone }: IntroRunParams): IntroRun {
  const [isThere, setIsThere] = useState(false);
  const [isSeen, setIsSeen] = useState(false);
  const [mayEnd, setMayEnd] = useState(false);
  const isShown = usePageShown();
  const { begun, setBegun, sound } = useBeginning({ isLoaded: isThere && isShown });
  const done = useOnce(() => {
    console.error('IntroLab done');
    onDone();
  });
  const letEnd = () => setMayEnd(true);
  const hasBegun = begun !== null;

  useAfter({ ms: 0, while: hasBegun }, () => {
    console.error('IntroLab begun');
    onBegin?.();
  });
  useAfter({ ms: 0, while: isAppReady }, () => console.error('IntroLab app ready'));
  useAfter({ ms: 0, while: mayEnd }, () => console.error('IntroLab may end'));
  useAfter({ ms: SEEN_MS, while: hasBegun }, () => setIsSeen(true));
  useAfter({ ms: GIVE_UP_MS, while: !isThere }, () => {
    console.error('IntroLab gives up: no film');
    done();
  });
  useAfter({ ms: HIDDEN_MS, while: !isShown }, () => {
    console.error('IntroLab gives up: hidden');
    done();
  });
  useAfter({ ms: SETTLE_MS, while: isAppReady && hasBegun }, letEnd);
  useAfter({ ms: PATIENCE_MS, while: hasBegun }, letEnd);
  useAfter({ ms: LENGTH * 1000 + SLACK_MS, while: mayEnd }, done);

  const skip = () => {
    if (begun === null) {
      done();
    } else if (secondsSince(begun) < RESTS) {
      console.error('IntroLab skipped');
      sound.fade();
      setBegun(Date.now() - OPENS * 1000);
    }
  };
  const press = sound.isRefused ? sound.play : skip;
  return { begun, isSeen, mayEnd, isLoaded: () => {
    console.error('IntroLab film is there');
    setIsThere(true);
  }, skip, press, done };
}
