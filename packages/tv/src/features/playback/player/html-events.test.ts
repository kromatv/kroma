// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import { onceCanPlay } from './html-events';

describe('waiting for the element to be able to play', () => {
  it('answers the first time only', () => {
    const video = document.createElement('video');
    const then = vi.fn();
    onceCanPlay(video, then);

    video.dispatchEvent(new Event('canplay'));
    video.dispatchEvent(new Event('canplay'));

    expect(then).toHaveBeenCalledOnce();
  });

  it('does not answer once it is called off', () => {
    const video = document.createElement('video');
    const then = vi.fn();
    const callOff = onceCanPlay(video, then);

    callOff();
    video.dispatchEvent(new Event('canplay'));

    expect(then).not.toHaveBeenCalled();
  });
});
