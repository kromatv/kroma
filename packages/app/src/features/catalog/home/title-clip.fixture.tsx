import { UserId } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import { PreviewClipsProvider } from '@kromatv/ui';
import { webDocument } from '@kromatv/ui/kit';
import { act, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';
import { vi } from 'vitest';

const ADA = { id: UserId.parse('ada'), audioLanguage: 'fr' };

/** How long a clip waits before it is called, and how long it takes to go. */
export const LOOKED_AT_MS = 1000;
export const FADE_MS = 700;

/** `ui` on a server that has preview clips. */
export const withClips = (ui: ReactElement, clips = true) => (
  <FlagsProvider value={{ previewClips: clips }}>
    <PreviewClipsProvider user={ADA} av1={false} first="silent">
      {ui}
    </PreviewClipsProvider>
  </FlagsProvider>
);

/** A clock to move by hand, and films that start at once when they are asked to. */
export function stageFilms() {
  const film = HTMLMediaElement.prototype;
  vi.useFakeTimers();
  vi.spyOn(film, 'load').mockImplementation(() => {});
  vi.spyOn(film, 'play').mockResolvedValue();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  return { pause: vi.spyOn(film, 'pause').mockImplementation(() => {}) };
}

const films = () => [...(webDocument()?.querySelectorAll('video') ?? [])];

/** The films drawn now, as the paths they are asked for. */
export const clips = () => films().map((film) => new URL(film.src).pathname);

export const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Looks at a still until its clip covers it. */
export async function watchClip() {
  await wait(LOOKED_AT_MS);
  const film = films().at(-1);
  if (!film) {
    throw new Error('no clip is drawn');
  }
  fireEvent.playing(film);
  return film;
}
