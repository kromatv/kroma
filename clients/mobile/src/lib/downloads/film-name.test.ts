import { mediaItem } from '@kromatv/client/test';
import { expect, it } from 'vitest';
import { filmName } from './film-name';

const film = (title: string, year: number | null = null) => mediaItem('itm_1', { title, year });

it('gives a film its title and its year', () => {
  expect(filmName(film('Heat', 1995))).toBe('Heat (1995)');
});

it('gives a film no year when nobody knows it', () => {
  expect(filmName(film('Heat'))).toBe('Heat');
});

it('puts an episode under its show, in the order it is watched', () => {
  const episode = mediaItem('itm_2', {
    kind: 'episode',
    title: 'severance.s01e02.1080p',
    showTitle: 'Severance',
    season: 1,
    episode: 2,
    episodeTitle: 'Half Loop',
    year: 2022,
  });

  expect(filmName(episode)).toBe('Severance S01E02 Half Loop');
});

it.each([
  ['Mission: Impossible', 'Mission - Impossible'],
  ['Star Wars : Un nouvel espoir', 'Star Wars - Un nouvel espoir'],
  ['3:10 to Yuma', '3-10 to Yuma'],
  ['Fahrenheit 9/11', 'Fahrenheit 9-11'],
  ['Who? "Me"*', 'Who Me'],
  ['Qui  veut * la peau ?', 'Qui veut la peau'],
  ['...And Justice for All', 'And Justice for All'],
  ['S.O.S. ', 'S.O.S.'],
  ['Amélie', 'Amélie'],
])('writes %s so that any computer can hold the file', (title, name) => {
  expect(filmName(film(title))).toBe(name);
});

it('cuts a title no file name could hold', () => {
  expect(filmName(film('長'.repeat(200)))).toBe('長'.repeat(80));
});

it('falls back on the item when its title leaves nothing to write', () => {
  expect(filmName(film('???'))).toBe('itm_1');
});
