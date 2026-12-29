import { press, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppPlatform } from '#app/shared/platform/app-platform';
import { drawInShell } from '../home-shell.fixture';
import { movieEntry, rowsOf, showEntry } from '../row-entry.fixture';
import { clips, FADE_MS, stageFilms, wait, watchClip, withClips } from '../title-clip.fixture';
import { TURN_EVERY_MS } from '../use-hero-pager.hook';
import { HomeOpening } from './home-opening.component';

const heat = movieEntry('itm_1', 'Heat');
const andor = showEntry('shw_1', 'Andor');
const HEAT = '/api/items/itm_1/preview';
const ANDOR = '/api/shows/shw_1/preview';

interface Drawn {
  entries?: ReturnType<typeof rowsOf>;
  on?: boolean;
  over?: Partial<AppPlatform>;
}

const draw = ({ entries = rowsOf(heat, andor), on = true, over }: Drawn = {}) =>
  drawInShell(
    withClips(<HomeOpening entries={entries} title="Tonight" resumable={[]} />, on),
    over,
  );

const inView = () => screen.getByRole('tab', { selected: true }).getAttribute('aria-label');

let films = stageFilms();

beforeEach(() => {
  windowWidth(390);
  films = stageFilms();
});

describe("the clips of the home's opening", () => {
  it('plays the clip of the title in view, and no other', async () => {
    draw();
    await wait(0);

    await watchClip();

    expect(clips()).toEqual([HEAT]);
  });

  it('stays on a title for as long as its clip plays, and turns as it ends', async () => {
    draw();
    await wait(0);
    const film = await watchClip();

    await wait(TURN_EVERY_MS * 2);
    const during = inView();
    fireEvent.ended(film);
    const after = inView();
    await wait(FADE_MS);
    await watchClip();

    expect([during, after]).toEqual(['Show Heat', 'Show Andor']);
    expect(clips()).toEqual([ANDOR]);
  });

  it('holds the clip and the slideshow with one press', async () => {
    draw();
    await wait(0);
    const film = await watchClip();
    films.pause.mockClear();

    press('Pause the slideshow');
    expect(films.pause).toHaveBeenCalledOnce();
    fireEvent.ended(film);
    await wait(TURN_EVERY_MS * 2);

    expect(inView()).toBe('Show Heat');
  });

  it('gives the still back when the reader turns to another title', async () => {
    draw();
    await wait(0);
    const film = await watchClip();

    fireEvent.click(screen.getByRole('tab', { name: 'Show Andor' }));

    expect(film.parentElement?.style.opacity).toBe('0');
    await wait(FADE_MS);
    expect(clips()).toEqual([]);
    expect(inView()).toBe('Show Andor');
  });

  it('goes on turning past a title whose clip cannot be read', async () => {
    draw();
    await wait(1000);

    fireEvent.error(document.querySelector('video') ?? document);
    await wait(TURN_EVERY_MS);

    expect(inView()).toBe('Show Andor');
  });

  it('has the button of the sound from its first clip on', async () => {
    draw();
    await wait(0);
    expect(screen.queryByRole('button', { name: "Play the clip's sound" })).toBeNull();
    const film = await watchClip();

    press("Play the clip's sound");

    expect(film.muted).toBe(false);
    fireEvent.ended(film);
    await wait(FADE_MS);
    expect(screen.getByRole('button', { name: 'Mute the clip' })).toBeTruthy();
  });

  it('plays the clip of a title that stands alone, with nothing to turn', async () => {
    draw({ entries: rowsOf(heat) });
    await wait(0);
    expect(screen.queryAllByRole('button', { name: /clip|slideshow/ })).toHaveLength(0);

    await watchClip();

    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause the slideshow' })).toBeNull();
    expect(screen.getByRole('button', { name: "Play the clip's sound" })).toBeTruthy();
  });

  it.each([
    ['the server has none', { on: false }],
    ['another page is over the home', { over: { PageInFront: ({ children }) => children(false) } }],
    ['nobody is signed in', { over: { client: null } }],
  ] satisfies [string, Drawn][])('plays none when %s', async (_, drawn) => {
    draw(drawn);
    await wait(0);

    await wait(5000);

    expect(clips()).toEqual([]);
  });
});
