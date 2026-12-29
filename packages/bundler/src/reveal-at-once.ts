import type { Plugin } from 'vite';

const REACT_DOM = /\/react-dom\/cjs\/react-dom-client\.production\.js$/;
const HOLD = 'globalMostRecentFallbackTime + 300 - now()';

/** Has React draw what comes out of a loading state as soon as it is there. By
 *  itself it holds it until 300 ms after the last loading state was drawn, on
 *  every page and dialog whose code or data was not there yet. Build only. */
export function revealAtOnce(): Plugin {
  return {
    name: 'kroma:reveal-at-once',
    apply: 'build',
    transform: {
      filter: { id: REACT_DOM },
      handler(code) {
        if (!code.includes(HOLD)) {
          this.error(`react-dom no longer reads "${HOLD}": look for what holds a reveal now.`);
        }
        return { code: code.replace(HOLD, HOLD.replace('300', '0')), map: null };
      },
    },
  };
}
