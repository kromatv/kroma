import { act } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { type MockInstance, vi } from 'vitest';
import { webDocument } from '#ui/lib/dom/dom';
import { PreviewClip, type PreviewClipProps } from './preview-clip.component';

export const FADED = 700;

type Films = Record<'play' | 'pause', MockInstance>;

/** A clock to move by hand, and films that say what is asked of them. */
export function stageFilms(): Films {
  const film = HTMLMediaElement.prototype;
  vi.useFakeTimers();
  vi.spyOn(film, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  return {
    play: vi.spyOn(film, 'play').mockResolvedValue(),
    pause: vi.spyOn(film, 'pause').mockImplementation(() => {}),
  };
}

export const pass = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

export const clips = () => [...(webDocument()?.querySelectorAll('video') ?? [])];

export const clip = () => {
  const [first] = clips();
  if (!first) {
    throw new Error('no clip is drawn');
  }
  return first;
};

export const opacityOf = (film: HTMLVideoElement) => film.parentElement?.style.opacity;

export const Laid = (props: Readonly<Partial<PreviewClipProps>>) => (
  <PreviewClip src="https://kroma.test/a.mp4" {...props} />
);
