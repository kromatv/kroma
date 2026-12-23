// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilmColors } from './film-colors';

const drawImage = vi.fn();

function filmWith(readyState: number) {
  const film = document.createElement('video');
  Object.defineProperty(film, 'readyState', { value: readyState });
  return film;
}

function colorsOf(film: HTMLVideoElement) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    Object.assign(Object.create(null), { drawImage }),
  );
  return new FilmColors(film);
}

afterEach(() => {
  drawImage.mockClear();
  vi.restoreAllMocks();
});

describe('FilmColors', () => {
  it('looks at the film a few times a second, not at every frame', () => {
    const film = filmWith(HTMLMediaElement.HAVE_ENOUGH_DATA);
    const colors = colorsOf(film);
    const { version } = colors.texture;

    for (let frame = 0; frame < 12; frame += 1) {
      colors.step(1 / 120);
    }

    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage).toHaveBeenLastCalledWith(film, 0, 0, 16, 9);
    expect(colors.texture.version).toBe(version + 2);
  });

  it('waits for a film that is not there yet', () => {
    const colors = colorsOf(filmWith(HTMLMediaElement.HAVE_NOTHING));

    colors.step(1);

    expect(drawImage).not.toHaveBeenCalled();
  });
});
