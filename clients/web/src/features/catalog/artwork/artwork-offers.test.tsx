import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import { sizedBy } from '@kromatv/ui/testing';
import { art, offer, offersOf, openArtwork, press, turnTo } from './artwork-dialog.fixture';

beforeAll(() => sizedBy(() => ({ width: 800, height: 600 })));

async function tilesOf(name: string) {
  const wall = await screen.findByRole('radiogroup', { name });
  return within(wall).findAllByRole('radio');
}

async function namesOf(name: string) {
  const tiles = await tilesOf(name);
  return tiles.map((tile) => tile.getAttribute('aria-label'));
}

async function pressTile(name: string, at: number) {
  const tile = (await tilesOf(name))[at];
  if (!tile) {
    throw new Error('no such picture');
  }
  fireEvent.click(tile);
}

it('offers the pictures TMDB has, each with its language and its size', async () => {
  const poster = [
    offer('fr.jpg', { language: 'fr', width: 2000, height: 3000 }),
    offer('none.jpg', { language: null, current: true }),
    offer('odd.jpg', { language: 'zz' }),
  ];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');

  expect(await namesOf('Poster')).toEqual([
    'French, 2000 × 3000',
    'No text, 1000 × 1500',
    'ZZ, 1000 × 1500',
  ]);
  const ticked = (await tilesOf('Poster')).map((tile) => tile.getAttribute('aria-checked'));
  expect(ticked).toEqual(['false', 'true', 'false']);
  expect(document.querySelector('img[src="/api/images/fr.jpg"]')).not.toBeNull();
});

it('keeps the picture pressed, then reads both lists again', async () => {
  art.offers.mockResolvedValue(offersOf({ logo: [offer('heat.png')] }));
  art.chooseOffered.mockResolvedValue({ url: '/api/images/chosen-heat.png' });
  openArtwork('show', 's1');
  turnTo('Logo');

  await pressTile('Logo', 0);

  await waitFor(() =>
    expect(art.chooseOffered).toHaveBeenCalledWith(
      { kind: 'show', id: 's1', role: 'logo' },
      'heat.png',
    ),
  );
  await waitFor(() => expect(art.offers).toHaveBeenCalledTimes(2));
  expect(art.get).toHaveBeenCalledTimes(2);
});

it('takes no other press while a picture is being kept', async () => {
  const kept = { resolve: () => {} };
  art.offers.mockResolvedValue(offersOf({ poster: [offer('a.jpg'), offer('b.jpg')] }));
  const keeping = new Promise<void>((resolve) => {
    kept.resolve = resolve;
  });
  art.chooseOffered.mockReturnValue(keeping);
  openArtwork('item', 'm1');

  await pressTile('Poster', 0);
  await pressTile('Poster', 1);
  await pressTile('Poster', 0);

  expect(art.chooseOffered).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'From a link' })).toHaveProperty('disabled', true);
  await act(async () => kept.resolve());
  await pressTile('Poster', 1);
  await waitFor(() => expect(art.chooseOffered).toHaveBeenCalledTimes(2));
});

it('shows the pictures of one language once it is picked', async () => {
  const poster = [
    offer('fr.jpg', { language: 'fr' }),
    offer('en.jpg'),
    offer('en-2.jpg'),
    offer('none.jpg', { language: null }),
  ];
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  fireEvent.click(screen.getByLabelText(/^Language/));
  fireEvent.click(await screen.findByText('English', { selector: '[role="option"] *' }));

  expect(await namesOf('Poster')).toEqual(['English, 1000 × 1500', 'English, 1000 × 1500']);
});

it('has no language to pick when every picture is in the same one', async () => {
  art.offers.mockResolvedValue(offersOf({ poster: [offer('a.jpg'), offer('b.jpg')] }));
  openArtwork('item', 'm1');
  await tilesOf('Poster');

  expect(screen.queryByLabelText(/^Language/)).toBeNull();
});

it('shows a long list a page at a time', async () => {
  const poster = Array.from({ length: 110 }, (_, i) => offer(`${i}.jpg`));
  art.offers.mockResolvedValue(offersOf({ poster }));
  openArtwork('item', 'm1');
  expect(await namesOf('Poster')).toHaveLength(48);

  press('Show 48 more');
  expect(await namesOf('Poster')).toHaveLength(96);
  press('Show 14 more');

  expect(await namesOf('Poster')).toHaveLength(110);
  expect(screen.queryByRole('button', { name: /more$/ })).toBeNull();
});

it('says when TMDB has no such picture', async () => {
  openArtwork('season', 's1:2', ['poster']);

  expect(await screen.findByText('No picture on TMDB.')).toBeTruthy();
  expect(art.offers).toHaveBeenCalledWith('season', 's1:2');
});

it('asks TMDB again when it did not answer', async () => {
  art.offers.mockRejectedValueOnce(new Error('timed out'));
  art.offers.mockResolvedValueOnce(offersOf({ poster: [offer('a.jpg')] }));
  openArtwork('item', 'm1');
  await screen.findByText('TMDB did not answer.');

  press('Try again');

  expect(await namesOf('Poster')).toEqual(['English, 1000 × 1500']);
});
