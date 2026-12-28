import { useEffect, useState } from 'react';
import { enter, type Place, sayClosed, sayHere, startAgain } from '#demo/lib/door';
import { wasUsedLately } from '#demo/lib/use';

const SAY_HERE_EVERY_MS = 60_000;

/** Where a visit stands: at the doors, waiting for its server, on it, or after it. */
type Step = 'doors' | 'starting' | 'open' | 'over' | 'failed';

interface State {
  step: Step;
  isWatchOnly: boolean;
}

export interface Visit extends State {
  begin: () => void;
  beginAgain: () => void;
}

const FAILED: State = { step: 'failed', isWatchOnly: false };

const stateIn = ({ isOpen, isWatchOnly }: Place): State => ({
  step: isOpen ? 'open' : 'over',
  isWatchOnly,
});

/** Says each minute that the visitor is there, and hears when their server is gone. */
function usePresence(step: Step, onNews: (state: State) => void): void {
  useEffect(() => {
    if (step !== 'open') {
      return undefined;
    }
    const say = async () => {
      if (document.visibilityState === 'visible' && wasUsedLately(Date.now())) {
        onNews(stateIn(await sayHere()));
      }
    };
    const timer = setInterval(() => void say().catch(() => {}), SAY_HERE_EVERY_MS);
    addEventListener('pagehide', sayClosed);
    return () => {
      clearInterval(timer);
      removeEventListener('pagehide', sayClosed);
    };
  }, [step, onNews]);
}

const isAtDoors = () => location.pathname === '/';

const settled = (place: Promise<Place>) => place.then(stateIn).catch(() => FAILED);

/** A visit to the demo, from the server it gets to the end of that server. It begins at the
 * doors on the first page, and at once on any other. */
export function useVisit(): Visit {
  const [state, setState] = useState<State>(() => ({
    step: isAtDoors() ? 'doors' : 'starting',
    isWatchOnly: false,
  }));
  useEffect(() => {
    if (!isAtDoors()) {
      void settled(enter()).then(setState);
    }
  }, []);
  usePresence(state.step, setState);

  const begin = (getPlace: () => Promise<Place>) => () => {
    setState({ step: 'starting', isWatchOnly: false });
    void settled(getPlace()).then(setState);
  };
  return { ...state, begin: begin(enter), beginAgain: begin(startAgain) };
}
