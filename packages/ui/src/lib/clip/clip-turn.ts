type Told = (mine: boolean) => void;

const asked: Told[] = [];

/** Asks for the one place where a clip plays on this device. The latest to ask has
 * it, and the one before gets it back once that one is done. */
export function takeTurn(told: Told): () => void {
  asked.at(-1)?.(false);
  asked.push(told);
  told(true);
  return () => {
    const at = asked.lastIndexOf(told);
    const had = at === asked.length - 1;
    asked.splice(at, 1);
    if (had) {
      asked.at(-1)?.(true);
    }
  };
}
