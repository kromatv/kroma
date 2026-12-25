const LONGEST_WAIT_MS = 5000;

/** What a download says of itself while it has the line. */
export interface Turn {
  /** Its answer began to come, `size` bytes long. */
  answered: (size: number) => void;
  /** So many more bytes of it are in. */
  took: (bytes: number) => void;
}

type Download<T> = (turn: Turn) => Promise<T>;

const sleep = (ms: number) => new Promise((wake) => setTimeout(wake, ms));

/** Has downloads that were asked for together come one after the other, each asked
 * for in time to begin as the one before it ends, so that the line never rests
 * between them and no two of them share it. */
export function oneAfterTheOther(): <T>(download: Download<T>) => Promise<T> {
  const line = { free: Promise.resolve() };
  return (download) =>
    new Promise((resolve, reject) => {
      const before = line.free;
      line.free = new Promise((leave) => {
        void Promise.race([before, sleep(LONGEST_WAIT_MS)])
          .then(() => download(turnUntil(leave)))
          .then(resolve, reject)
          .finally(leave);
      });
    });
}

function turnUntil(leave: () => void): Turn {
  const asked = performance.now();
  let answered = asked;
  let left = Infinity;
  let taken = 0;
  return {
    answered: (size) => {
      answered = performance.now();
      left = size || Infinity;
    },
    took: (bytes) => {
      taken += bytes;
      left -= bytes;
      const missing = (left / taken) * (performance.now() - answered);
      if (missing <= answered - asked) {
        leave();
      }
    },
  };
}
