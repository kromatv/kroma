// @vitest-environment jsdom
import type { Answers } from '@kromatv/module-sdk/testing';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { rules } from './rules.fixtures';
import { SizesView } from './sizes-view.component';
import { edge, fieldOf, fill, isHeld, onStage, pressButton, pressSegment } from './stage.fixture';

const SAVE = 'PUT /acquisition/sizes';

const MOVIE = 'Blu-ray 2160p';

function openSizes(answers: Answers = { [SAVE]: { ok: true } }) {
  const onSaved = vi.fn(() => Promise.resolve());
  const shown = rules({
    qualities: ['bluray-2160p'],
    sizes: {
      movie: [{ quality: 'bluray-2160p', min: 10, preferred: 60, max: 100 }],
      episode: [],
      movieRuntime: 120,
      episodeRuntime: 45,
    },
  });
  const stage = onStage(<SizesView rules={shown} onSaved={onSaved} />, answers);
  return { ...stage, onSaved };
}

describe('the sizes a quality may have', () => {
  it('open on films, with their usual length', () => {
    openSizes();

    expect(fieldOf(`${MOVIE} acq.sizeMax`).value).toBe('100');
    expect(fieldOf('acq.defaultRuntime').value).toBe('120');
  });

  it('show the episodes and their own length once picked', () => {
    openSizes();

    pressSegment('acq.sizesEpisodes');

    expect(fieldOf(`${MOVIE} acq.sizeMax`).value).toBe('');
    expect(fieldOf('acq.defaultRuntime').value).toBe('45');
  });

  it('save both tables at once, a blank cell as no limit', async () => {
    const { requests, onSaved } = openSizes();
    fill(`${MOVIE} acq.sizeMax`, '');
    pressSegment('acq.sizesEpisodes');
    fill('acq.defaultRuntime', '50');
    fill(`${MOVIE} acq.sizeMin`, '5');

    pressButton('common.save');

    expect(await screen.findByText('acq.sizesSaved')).toBeTruthy();
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(requests).toEqual([
      {
        route: SAVE,
        body: {
          movie: [{ quality: 'bluray-2160p', min: 10, preferred: 60, max: null }],
          episode: [{ quality: 'bluray-2160p', min: 5, preferred: null, max: null }],
          movieRuntime: 120,
          episodeRuntime: 50,
        },
      },
    ]);
  });

  it.each([
    ['a size that is not a number', `${MOVIE} acq.sizeMin`, 'ten'],
    ['a range out of order', `${MOVIE} acq.sizeMax`, '1'],
    ['a length of nothing', 'acq.defaultRuntime', '0'],
  ])('refuse %s', (_, label, value) => {
    openSizes();
    expect(isHeld('common.save')).toBe(false);

    fill(label, value);

    expect(screen.getByText('acq.sizesBad')).toBeTruthy();
    expect(isHeld('common.save')).toBe(true);
  });

  it('name the cell that is wrong once the other table is shown', () => {
    openSizes();
    fill(`${MOVIE} acq.sizeMax`, '1');

    pressSegment('acq.sizesEpisodes');

    expect(screen.getByText(`acq.sizesMovies · ${MOVIE} acq.sizeMax`)).toBeTruthy();
  });

  it('name the length that is wrong once the other table is shown', () => {
    openSizes();
    const sound = edge(`${MOVIE} acq.sizeMin`);
    fill('acq.defaultRuntime', '0');
    expect(edge('acq.defaultRuntime')).not.toBe(sound);

    pressSegment('acq.sizesEpisodes');

    expect(edge('acq.defaultRuntime')).toBe(sound);

    expect(screen.getByText('acq.sizesMovies · acq.defaultRuntime')).toBeTruthy();
  });

  it('say why the save was refused and keep what was typed', async () => {
    const { onSaved } = openSizes({ [SAVE]: new Error('the settings are read only') });
    fill(`${MOVIE} acq.sizeMax`, '90');

    pressButton('common.save');

    expect(await screen.findByText('the settings are read only')).toBeTruthy();
    expect(fieldOf(`${MOVIE} acq.sizeMax`).value).toBe('90');
    await waitFor(() => expect(isHeld('common.save')).toBe(false));
    expect(onSaved).not.toHaveBeenCalled();
  });
});
