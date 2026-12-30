import { type Direction, Directions } from '@kromatv/spatial-nav';

type Typist = (key: string) => void;

/** Whoever collects what a keyboard types. The Enter struck next is theirs too: it ends what was
 *  typed rather than pressing the key that is lit. */
export function createTypists() {
  const typists = new Set<Typist>();
  let typing = false;
  const tell = (key: string) => {
    for (const typist of typists) {
      typist(key);
    }
  };
  return {
    /** Tells `typist` every key until the function it returns is called. */
    join(typist: Typist) {
      typists.add(typist);
      return () => {
        typists.delete(typist);
        typing = false;
      };
    },
    type(key: string) {
      typing = typists.size > 0;
      tell(key);
    },
    /** Whether a press goes to them rather than to the focus. */
    take(direction: Direction): boolean {
      const ends = typing && direction === Directions.ENTER;
      typing = false;
      if (ends) {
        tell('Enter');
      }
      return ends;
    },
  };
}
