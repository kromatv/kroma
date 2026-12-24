/** Hands `measured` the time between two frames, for as long as it runs. */
export function createFrameLoop(measured: (ms: number) => void) {
  let last = 0;
  let handle: number | undefined;

  const tick = (now: number) => {
    if (handle === undefined) {
      return;
    }
    if (last) {
      measured(now - last);
    }
    last = now;
    handle = requestAnimationFrame(tick);
  };

  const forgetLast = () => {
    last = 0;
  };
  const start = () => {
    if (handle === undefined) {
      forgetLast();
      handle = requestAnimationFrame(tick);
    }
  };
  const stop = () => {
    if (handle !== undefined) {
      cancelAnimationFrame(handle);
    }
    handle = undefined;
  };
  return { running: () => handle !== undefined, start, stop, forgetLast };
}
