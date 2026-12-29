import { press } from '@kromatv/ui/testing';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  add,
  edits,
  held,
  NOTHING_WRITTEN,
  open,
  SHOWN,
  save,
  type,
  WRITTEN,
} from './title-info-stage.fixture';

it('shows what was written and saves what changed', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1');

  expect(await screen.findByDisplayValue('Heat')).toBeTruthy();
  type('Summary', ' A thief and a detective. ');
  add('Genres', 'Drama');
  add('Directors', ' Michael Mann ');
  type('Release date', '1987-0x3-01');
  type('Sort title', ' Heat, the ');
  type('Original title', ' Heat ');
  type('Tagline', ' A Los Angeles crime saga ');
  type('Age rating', ' Rated R ');
  add('Studios', 'Forward Pass');
  add('Tags', ' Christmas ');
  save();

  await closed;
  expect(edits.get).toHaveBeenCalledWith('item', 'm1');
  expect(edits.put).toHaveBeenCalledWith('item', 'm1', {
    title: 'Heat',
    originalTitle: 'Heat',
    sortTitle: 'Heat, the',
    tagline: 'A Los Angeles crime saga',
    overview: 'A thief and a detective.',
    year: null,
    released: '1987-03-01',
    genres: ['Crime', 'Drama'],
    directors: ['Michael Mann'],
    contentRating: 'Rated R',
    cast: null,
    crew: null,
    studios: ['Forward Pass'],
    countries: null,
    originalLanguage: null,
    runtime: null,
    tags: ['Christmas'],
  });
});

it('holds each name of a list as a tag that its own button takes out', async () => {
  edits.get.mockResolvedValue({ ...WRITTEN, genres: ['Crime', 'Drama'] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  press('Remove Crime');
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({ genres: ['Drama'] }),
  );
});

it.each([
  { typed: 'we', offered: 'Western' },
  { typed: 'ho', offered: 'horror' },
])('offers the genres of the library as the person types $typed', async ({ typed, offered }) => {
  edits.get.mockResolvedValue(WRITTEN);
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  fireEvent.change(screen.getByRole('combobox', { name: 'Genres' }), { target: { value: typed } });

  expect(await screen.findByRole('option', { name: offered })).toBeTruthy();
  expect(screen.queryByRole('option', { name: 'Thriller' })).toBeNull();
});

it('offers each tag the library carries once, the most used first, then by name', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tags' }), { key: 'ArrowDown' });

  await waitFor(() => {
    const offered = screen.getAllByRole('option').map((option) => option.textContent);
    expect(offered).toEqual(['Christmas', 'Anime', 'Noir']);
  });
});

it('names the title once, under what it edits, beside a close button', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  const closed = open('show', 's1');

  await screen.findByDisplayValue('Heat');
  expect(screen.getAllByText('heat.1995')).toHaveLength(1);
  expect(screen.getByText('Info')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  await closed;
  expect(edits.put).not.toHaveBeenCalled();
});

it('asks an episode for its name, air date and summary, and saves them on the item', async () => {
  edits.get.mockResolvedValue({ ...WRITTEN, title: 'Pilot', year: null, genres: [] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('episode', 'e1');

  expect(await screen.findByDisplayValue('Pilot')).toBeTruthy();
  expect(screen.queryByLabelText('Sort title')).toBeNull();
  expect(screen.queryByLabelText('Original title')).toBeNull();
  expect(screen.queryByLabelText('Tagline')).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Genres' })).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Directors' })).toBeNull();
  expect(screen.queryByLabelText('Age rating')).toBeNull();
  type('Air date', '2008-01-20');
  type('Summary', 'A teacher turns to crime.');
  save();

  await closed;
  expect(edits.get).toHaveBeenCalledWith('item', 'e1');
  expect(edits.put).toHaveBeenCalledWith('item', 'e1', {
    ...NOTHING_WRITTEN,
    title: 'Pilot',
    overview: 'A teacher turns to crime.',
    released: '2008-01-20',
  });
});

it('asks a season for its name and summary alone, and saves them on the season', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('season', 'sh1:2', { ...SHOWN, title: 'Book Two: Earth', overview: null });

  expect(await screen.findByPlaceholderText('Book Two: Earth')).toBeTruthy();
  expect(screen.queryByLabelText('Air date')).toBeNull();
  expect(screen.queryByLabelText('Tagline')).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Genres' })).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Actor 1' })).toBeNull();
  type('Summary', 'Aang looks for an earthbender.');
  save();

  await closed;
  expect(edits.get).toHaveBeenCalledWith('season', 'sh1:2');
  expect(edits.put).toHaveBeenCalledWith('season', 'sh1:2', {
    ...NOTHING_WRITTEN,
    overview: 'Aang looks for an earthbender.',
  });
});

it('says why an edit was not saved and stays open', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  edits.put.mockRejectedValue(new Error('refused'));
  void open('show', 's1');

  await screen.findByDisplayValue('Heat');
  save();

  expect(await screen.findByText('Could not save the info.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
});

it('says when what was written cannot be read', async () => {
  edits.get.mockRejectedValue(new Error('down'));
  void open('show', 's1');

  expect(await screen.findByText('Could not load the info.')).toBeTruthy();
});

it('opens on what the page shows where nothing was written', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  void open('item', 'm1', SHOWN);

  expect(await screen.findByPlaceholderText('Sehnsucht Nach Youkali')).toBeTruthy();

  expect(screen.getByPlaceholderText('Sehnsucht nach Youkali')).toBeTruthy();
  expect(screen.getByPlaceholderText('2020')).toBeTruthy();
  expect(screen.getByPlaceholderText('Songs for a lost paradise.')).toBeTruthy();
  expect(screen.getByPlaceholderText('A return to nature in songs and dance.')).toBeTruthy();
  expect(screen.getByPlaceholderText('TP')).toBeTruthy();
  expect(screen.getByPlaceholderText('52')).toBeTruthy();
  expect(screen.getByPlaceholderText('German')).toBeTruthy();
  expect(held()).toEqual([
    'Germany',
    'France',
    'Drama',
    'Music',
    'Seen at Cannes',
    'Kurt Weill Foundation',
    'Arte',
    'Barbara Kusa',
    'Lotte Lenya',
  ]);
  expect(screen.getByRole('combobox', { name: 'Actor 1' })).toHaveProperty('value', 'Lotte Lenya');
  expect(screen.getByRole('combobox', { name: 'Actor 2' })).toHaveProperty('value', 'Kurt Weill');
});

it('leaves a list the page fills to the .nfo or TMDB until it changes', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  await screen.findByPlaceholderText('Sehnsucht Nach Youkali');
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({
      genres: null,
      directors: null,
      studios: null,
      countries: null,
      tags: null,
    }),
  );
});

it('gives a written field back to the .nfo or TMDB with Reset', async () => {
  edits.get.mockResolvedValue({ ...WRITTEN, studios: ['Forward Pass'] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Heat');
  const resets = screen.getAllByRole('button', { name: 'Reset' });
  for (const reset of resets) {
    fireEvent.click(reset);
  }

  expect(
    screen.getAllByText('When you save, the field goes back to the .nfo or TMDB.'),
  ).toHaveLength(resets.length);
  expect(screen.queryByDisplayValue('Heat')).toBeNull();
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({ title: null, genres: null, studios: null }),
  );
});

it('offers the people TMDB knows under what is typed, with what they are known for', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  edits.people.mockResolvedValue({
    results: [
      {
        tmdbId: 38,
        name: 'Michael Mann',
        photoUrl: null,
        department: 'Directing',
        knownFor: ['Heat', 'Collateral'],
      },
    ],
  });
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  fireEvent.change(screen.getByRole('combobox', { name: 'Directors' }), {
    target: { value: 'mann' },
  });

  expect(await screen.findByRole('option', { name: /Michael Mann/ })).toBeTruthy();
  expect(screen.getByText('Heat, Collateral')).toBeTruthy();
  expect(edits.people).toHaveBeenCalledWith('mann');
});

it('names the title once and closes from its own header', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  const closed = open('show', 's1');

  await screen.findByDisplayValue('Heat');
  expect(screen.getAllByText('heat.1995')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  await closed;
  expect(edits.put).not.toHaveBeenCalled();
});

it('offers the studios TMDB knows under what is typed, with their country', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  edits.studios.mockResolvedValue({
    results: [{ tmdbId: 41077, name: 'A24', logoUrl: null, country: 'US' }],
  });
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  fireEvent.change(screen.getByRole('combobox', { name: 'Studios' }), { target: { value: 'a2' } });

  expect(await screen.findByRole('option', { name: /A24/ })).toBeTruthy();
  expect(screen.getByText('US')).toBeTruthy();
  expect(edits.studios).toHaveBeenCalledWith('a2');
});

it('writes the runtime, and the language and countries by their codes', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  type('Runtime', '2h50');
  fireEvent.change(screen.getByRole('combobox', { name: 'Original language' }), {
    target: { value: ' japanese ' },
  });
  add('Countries', 'Japan');
  add('Countries', 'Atlantis');
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({
      runtime: 250,
      originalLanguage: 'ja',
      countries: ['JP', 'Atlantis'],
    }),
  );
});

it('names the countries and the language written as codes', async () => {
  edits.get.mockResolvedValue({
    ...WRITTEN,
    countries: ['US', 'Atlantis'],
    originalLanguage: 'fr',
    runtime: 95,
  });
  void open('item', 'm1');

  expect(await screen.findByDisplayValue('French')).toBeTruthy();

  expect(screen.getByDisplayValue('95')).toBeTruthy();
  expect(held()).toEqual(['United States', 'Atlantis', 'Crime']);
});

it('holds the runtime to a day of minutes', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  type('Runtime', '9999');

  expect(screen.getByDisplayValue('1440')).toBeTruthy();
});

it('saves no language it does not know', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  void open('item', 'm1');

  await screen.findByDisplayValue('Heat');
  fireEvent.change(screen.getByRole('combobox', { name: 'Original language' }), {
    target: { value: 'Klingon' },
  });

  expect(screen.getByText('Pick a language from the list.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
});
