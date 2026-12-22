import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '../media-item.fixture';
import { type HeldTitle, heldTitles, hold, isHeld, letGo } from './held';

function memory() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

const film: HeldTitle = { serverUrl: 'https://attic', userId: 'u1', item: movie([]), made: false };
const episode: HeldTitle = { ...film, item: episodeOf('s1') };

const ids = (titles: HeldTitle[]) => titles.map((title) => title.item.id);

describe('the titles held in their smaller size', () => {
  it('are remembered in the order they were asked for', () => {
    const store = memory();

    hold(store, film);
    hold(store, episode);

    expect(heldTitles(store)).toEqual([film, episode]);
    expect(isHeld(store, episode.item.id)).toBe(true);
  });

  it('are held once each, as they were last seen', () => {
    const store = memory();
    hold(store, film);

    hold(store, { ...film, made: true });

    expect(heldTitles(store)).toEqual([{ ...film, made: true }]);
  });

  it('are forgotten one by one, leaving nothing behind', () => {
    const store = memory();
    hold(store, film);
    hold(store, episode);

    letGo(store, film.item.id);
    const left = ids(heldTitles(store));
    letGo(store, episode.item.id);

    expect(left).toEqual([episode.item.id]);
    expect(store.kept.size).toBe(0);
  });

  it.each(['not json', '{"a":1}', '[{"item":null}]'])('read as none from %s', (text) => {
    const store = memory();
    store.setItem('kroma.downloads.smaller', text);

    expect(heldTitles(store)).toEqual([]);
  });

  it('are none where the device keeps nothing', () => {
    hold(null, film);

    expect(heldTitles(null)).toEqual([]);
    expect(isHeld(null, film.item.id)).toBe(false);
  });
});
