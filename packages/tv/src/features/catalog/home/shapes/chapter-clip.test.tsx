import { Focusable } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { homeOnScreen, homeSection } from '#tv/features/catalog/home/home.fixtures';
import { HomeSection } from '#tv/features/catalog/home/home-section.component';
import { mediaCard } from '#tv/shared/media.fixtures';

const host = createInputTestHost();
const LONG_ENOUGH_MS = 2000;

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false }),
}));

const HEAT = { type: 'movie', item: mediaCard({ id: 'm1', title: 'Heat' }) } as const;

beforeEach(() => {
  const film = HTMLMediaElement.prototype;
  vi.spyOn(film, 'play').mockResolvedValue();
  vi.spyOn(film, 'pause').mockImplementation(() => {});
  vi.spyOn(film, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

async function goDown() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });
  await act(async () => void (await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS)));
}

async function chapter(flags: { previewClips: boolean }) {
  const section = homeSection({ layout: 'collection', title: 'Heists', items: [HEAT] });
  const { drawn } = homeOnScreen(
    <>
      <HomeSection section={section} onHold={vi.fn()} />
      <Focusable label="Under it" onPress={vi.fn()} />
    </>,
    { newLayouts: true, ...flags },
  );
  host.render(drawn);
  await goDown();
}

const clip = () => document.querySelector('video')?.getAttribute('src') ?? null;

describe('a themed section on a television', () => {
  it('plays a few seconds of its first title while the focus is on it', async () => {
    await chapter({ previewClips: true });

    expect(clip()).toBe('film:m1');
  });

  it('shows its picture again once the focus is under it', async () => {
    await chapter({ previewClips: true });

    await goDown();

    expect(clip()).toBeNull();
  });

  it('keeps its picture for a viewer who wants no clip', async () => {
    await chapter({ previewClips: false });

    expect(clip()).toBeNull();
  });
});
