import { Focusable } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { homeOnScreen } from '#tv/features/catalog/home/home.fixtures';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { mediaCard, show } from '#tv/shared/media.fixtures';

const host = createInputTestHost();
const REST_MS = 300;
const fetched: string[] = [];

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false }),
}));

const TITLES = [
  { type: 'movie', item: mediaCard({ id: 'm1', title: 'Heat' }) },
  { type: 'show', show: show({ id: 's1', title: 'Silo' }) },
] as const;

function Tiles() {
  const tileOf = useHomeTile(vi.fn());
  return TITLES.map((entry) => {
    const { title, onPress, onFocus } = tileOf(entry);
    return (
      <Focusable key={title} label={title} onPress={onPress} onFocus={onFocus}>
        {null}
      </Focusable>
    );
  });
}

beforeEach(() => {
  fetched.length = 0;
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation((uri) => {
    fetched.push(uri);
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

const pressDown = () =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  });

async function restOnSilo(flags: { newTv: boolean }) {
  host.render(homeOnScreen(<Tiles />, flags).drawn);
  pressDown();
  pressDown();
  await act(async () => void (await vi.advanceTimersByTimeAsync(REST_MS)));
}

describe('a tile of the home', () => {
  it('has the picture of its page fetched once the focus rests on it', async () => {
    await restOnSilo({ newTv: true });

    expect(fetched).toEqual(['backdrop']);
  });

  it('fetches nothing where no picture grows into the page', async () => {
    await restOnSilo({ newTv: false });

    expect(fetched).toEqual([]);
  });
});
