import { press } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  add,
  edits,
  NOTHING_WRITTEN,
  open,
  SHOWN,
  save,
  type,
  WRITTEN,
} from './title-info-stage.fixture';

it('starts the cast from the one the page shows and leaves it to the provider until it changes', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  expect(await screen.findByDisplayValue('Jenny')).toBeTruthy();
  expect(screen.getByDisplayValue('Kurt Weill')).toBeTruthy();
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith('item', 'm1', expect.objectContaining({ cast: null }));
});

it('writes the cast in credit order once a row changes, is added or is removed', async () => {
  edits.get.mockResolvedValue({ ...NOTHING_WRITTEN, cast: [{ name: 'Al Pacino', role: null }] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  expect(await screen.findByDisplayValue('Al Pacino')).toBeTruthy();
  type("Actor 1's role", ' Vincent Hanna ');
  fireEvent.click(screen.getByRole('button', { name: 'Add an actor' }));
  add('Actor 2', 'Robert De Niro');
  fireEvent.click(screen.getByRole('button', { name: 'Add an actor' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove actor 3' }));
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({
      cast: [
        { name: 'Al Pacino', role: 'Vincent Hanna' },
        { name: 'Robert De Niro', role: null },
      ],
    }),
  );
});

it('puts the person picked from TMDB in a cast row, as one name', async () => {
  edits.get.mockResolvedValue({ ...NOTHING_WRITTEN, cast: [{ name: 'Al', role: null }] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  edits.people.mockResolvedValue({
    results: [
      {
        tmdbId: 1158,
        name: 'Al Pacino',
        photoUrl: '/tmdb/w185/pacino.jpg',
        department: 'Acting',
        knownFor: ['Heat'],
      },
    ],
  });
  const closed = open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Al');
  fireEvent.change(screen.getByRole('combobox', { name: 'Actor 1' }), {
    target: { value: 'Al P' },
  });
  fireEvent.click(await screen.findByRole('option', { name: /Al Pacino/ }));

  expect(screen.getByRole('combobox', { name: 'Actor 1' })).toHaveProperty('value', 'Al Pacino');
  expect(edits.people).toHaveBeenCalledWith('Al P');
  save();
  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({ cast: [{ name: 'Al Pacino', role: null }] }),
  );
});

it('gives a written cast back to the .nfo or TMDB with Reset', async () => {
  edits.get.mockResolvedValue({ ...NOTHING_WRITTEN, cast: [{ name: 'Al Pacino', role: null }] });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Al Pacino');
  press('Reset');

  expect(screen.queryByDisplayValue('Al Pacino')).toBeNull();
  expect(screen.getByText('When you save, the field goes back to the .nfo or TMDB.')).toBeTruthy();
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith('item', 'm1', expect.objectContaining({ cast: null }));
});

it('puts back the cast the page shows once a changed one is reset', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  void open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Jenny');
  press('Remove actor 1');
  expect(screen.queryByDisplayValue('Jenny')).toBeNull();
  press('Reset');

  expect(screen.getByDisplayValue('Jenny')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
});

it('starts the crew from the one the page shows, its directors aside', async () => {
  edits.get.mockResolvedValue(NOTHING_WRITTEN);
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  expect(await screen.findByDisplayValue('Roger Fernay')).toBeTruthy();
  expect(screen.getByRole('combobox', { name: "Crew member 1's job" })).toHaveProperty(
    'value',
    'Writer',
  );
  expect(screen.queryByRole('combobox', { name: 'Crew member 2' })).toBeNull();
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith('item', 'm1', expect.objectContaining({ crew: null }));
});

it('writes the crew with the jobs picked from the list, or any other', async () => {
  edits.get.mockResolvedValue({
    ...NOTHING_WRITTEN,
    crew: [{ name: 'Roger Fernay', job: 'Writer' }],
  });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Roger Fernay');
  press('Add a crew member');
  add('Crew member 2', 'Kurt Weill');
  fireEvent.change(screen.getByRole('combobox', { name: "Crew member 2's job" }), {
    target: { value: 'comp' },
  });
  fireEvent.click(await screen.findByRole('option', { name: 'Composer' }));
  press('Add a crew member');
  add('Crew member 3', 'Jane Doe');
  add("Crew member 3's job", 'Puppeteer');
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({
      cast: null,
      crew: [
        { name: 'Roger Fernay', job: 'Writer' },
        { name: 'Kurt Weill', job: 'Original Music Composer' },
        { name: 'Jane Doe', job: 'Puppeteer' },
      ],
    }),
  );
});

it('gives a written crew back to the .nfo or TMDB with Reset, the cast left alone', async () => {
  edits.get.mockResolvedValue({
    ...NOTHING_WRITTEN,
    cast: [{ name: 'Al Pacino', role: null }],
    crew: [{ name: 'Art Linson', job: 'Producer' }],
  });
  edits.put.mockImplementation((_kind, _id, edit) => Promise.resolve(edit));
  const closed = open('item', 'm1', SHOWN);

  await screen.findByDisplayValue('Art Linson');
  fireEvent.click(screen.getAllByRole('button', { name: 'Reset' })[1] ?? document.body);

  expect(screen.queryByDisplayValue('Art Linson')).toBeNull();
  expect(screen.getByText('When you save, the field goes back to the .nfo or TMDB.')).toBeTruthy();
  save();

  await closed;
  expect(edits.put).toHaveBeenCalledWith(
    'item',
    'm1',
    expect.objectContaining({ cast: [{ name: 'Al Pacino', role: null }], crew: null }),
  );
});

it('asks an episode for no cast and no crew', async () => {
  edits.get.mockResolvedValue(WRITTEN);
  void open('episode', 'e1');

  await screen.findByDisplayValue('Heat');

  expect(screen.queryByText('Cast')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add an actor' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Add a crew member' })).toBeNull();
});
