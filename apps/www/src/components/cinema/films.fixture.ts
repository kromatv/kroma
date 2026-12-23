import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

/** Films that start and stop at once, and whose clock a test moves by hand. */
export function filmsByHand() {
  let nextFrame: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    nextFrame = frame;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    nextFrame = undefined;
  });
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
  play.mockImplementation(async function start(this: HTMLMediaElement) {
    await Promise.resolve();
    fireEvent(this, new Event('playing'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function stop(
    this: HTMLMediaElement,
  ) {
    fireEvent(this, new Event('pause'));
  });
  return {
    play,
    isFollowed: () => nextFrame !== undefined,
    goTo: (film: HTMLVideoElement, seconds: number) => {
      Object.defineProperty(film, 'currentTime', { value: seconds, writable: true });
      act(() => nextFrame?.(0));
    },
  };
}
