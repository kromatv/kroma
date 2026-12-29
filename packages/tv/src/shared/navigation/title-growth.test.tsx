import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { Box, Focusable, Text, useFocusNav } from '@kromatv/ui/kit';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaItem, show } from '#tv/shared/media.fixtures';
import { GROW_MS, REVEAL_MS, SHRINK_MS } from '#tv/shared/navigation/move-stages';
import {
  TvClientProvider,
  TvNavProvider,
  TvOutlet,
  useNav,
  useParams,
} from '#tv/shared/navigation/router';
import { inFront, stubScreens } from '#tv/shared/navigation/router.fixtures';

const inputHost = createInputTestHost();

const STAGE = new DOMRect(0, 0, 1920, 1080);
const TILE = new DOMRect(400, 600, 260, 390);
const GROUND = 'https://kroma.test/dune.webp';
const FRAMES = 60;

const DUNE = mediaItem({ id: 'dune', title: 'Dune' });
const SILO = show({ id: 'silo', title: 'Silo' });

function Films() {
  const { go, reset } = useNav();
  return (
    <>
      <Focusable label="Dune" autoFocus onPress={() => go('movie', { item: DUNE })}>
        <Text>Dune</Text>
      </Focusable>
      <Focusable label="Series" onPress={() => reset('grid', { kind: 'series' })}>
        <Text>Series</Text>
      </Focusable>
      <Focusable label="Silo" onPress={() => go('show', { show: SILO })}>
        <Text>Silo</Text>
      </Focusable>
    </>
  );
}

function Movie() {
  const { back } = useNav();
  const { item } = useParams('movie');
  useFocusNav({ onBack: back });
  return (
    <Focusable label={`Play ${item.title}`} autoFocus onPress={() => {}}>
      <Text>{`Play ${item.title}`}</Text>
    </Focusable>
  );
}

const Series = () => (
  <Box>
    <Text>Every series</Text>
  </Box>
);

const Seasons = () => <Text>Every season</Text>;

async function pass(ms: number): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(FRAMES));
  if (ms > FRAMES) {
    await pass(ms - FRAMES);
  }
}

const press = (key: string) => {
  fireEvent.keyDown(screen.getByRole('main'), { key });
};

async function television() {
  const client = fakeClient({ media: { artwork: { backdropFor: () => GROUND } } });
  inputHost.render(
    onScreen(
      <FlagsProvider value={{ newTv: true }}>
        <TvClientProvider client={client}>
          <TvNavProvider
            screens={stubScreens({ profiles: Films, movie: Movie, show: Seasons, grid: Series })}
          >
            <TvOutlet />
          </TvNavProvider>
        </TvClientProvider>
      </FlagsProvider>,
      { remote: true },
    ),
  );
  await pass(FRAMES);
  inputHost.clearPressGuard();
}

const growing = () => document.querySelector(`img[src="${GROUND}"]`);
const isHidden = (one: Element | null): boolean =>
  one !== null && (getComputedStyle(one).opacity === '0' || isHidden(one.parentElement));
const inSight = () => growing() !== null && !isHidden(growing());

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(
    this: Element,
  ) {
    return this.textContent ? TILE : STAGE;
  });
});

afterEach(() => {
  sessionStorage.clear();
});

describe('a title opened from its picture', () => {
  it('has its picture fill the television, then gives way to its page', async () => {
    await television();

    press('Enter');
    await pass(FRAMES * 3);
    const onTheWay = [inSight(), inFront('Play Dune') !== null];
    await pass(GROW_MS + REVEAL_MS + FRAMES * 4);

    expect(onTheWay).toEqual([true, false]);
    expect(inFront('Play Dune')).not.toBeNull();
    expect(growing()).toBeNull();
  });

  it('hears no key while its picture is on the way', async () => {
    await television();
    press('Enter');
    await pass(FRAMES * 3);

    press('Escape');
    await pass(GROW_MS + REVEAL_MS + FRAMES * 4);

    expect(inFront('Play Dune')).not.toBeNull();
  });

  it('goes back into its tile', async () => {
    await television();
    press('Enter');
    await pass(GROW_MS + REVEAL_MS + FRAMES * 8);

    press('Escape');
    await pass(FRAMES);
    const onTheWay = inSight();
    await pass(SHRINK_MS + FRAMES * 8);

    expect(onTheWay).toBe(true);
    expect(growing()).toBeNull();
    expect(inFront('Dune')).not.toBeNull();
    expect(inFront('Play Dune')).toBeNull();
  });

  it('is a series as well as a film', async () => {
    await television();
    press('ArrowDown');
    press('ArrowDown');

    press('Enter');
    await pass(FRAMES * 3);
    const onTheWay = inSight();
    await pass(GROW_MS + REVEAL_MS + FRAMES * 4);

    expect(onTheWay).toBe(true);
    expect(growing()).toBeNull();
    expect(inFront('Every season')).not.toBeNull();
  });

  it('opens with no picture on the way for a viewer who asked for less movement', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await television();

    press('Enter');
    await pass(FRAMES);

    expect(growing()).toBeNull();
    expect(inFront('Play Dune')).not.toBeNull();
  });
});

describe('a section opened from another', () => {
  it('comes in without a picture', async () => {
    await television();
    press('ArrowDown');

    press('Enter');
    await pass(FRAMES);

    expect(growing()).toBeNull();
    expect(inFront('Every series')).not.toBeNull();
  });
});
