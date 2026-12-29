import { I18nProvider } from '#ui/services/i18n';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { GenreChoice, type GenreChoiceProps } from './genre-choice.component';

const { render } = createInputTestHost();

const GENRES = [
  { slug: 'drama', name: 'Drama', count: 12 },
  { slug: 'western', name: 'Western', count: 1 },
  { slug: 'action', name: 'Action', count: 4 },
  { slug: 'fantasy', name: 'Fantasy', count: 3 },
];

function choice(props: Partial<GenreChoiceProps> = {}, locale: 'en' | 'fr' = 'en') {
  const onPick = vi.fn();
  render(
    <I18nProvider locale={locale}>
      <GenreChoice genres={GENRES} width={620} onPick={onPick} {...props} />
    </I18nProvider>,
  );
  return onPick;
}

const spoken = () => screen.getAllByRole('button').map((tile) => tile.getAttribute('aria-label'));
const names = () => spoken().map((name) => name?.split(',')[0]);
const tile = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

describe('<GenreChoice>', () => {
  it.each([
    ['en', ['Action', 'Drama', 'Fantasy', 'Western']],
    ['fr', ['Action', 'Drame', 'Fantastique', 'Western']],
  ] as const)('stands the genres in alphabetical order in %s', (locale, order) => {
    choice({}, locale);

    expect(names()).toEqual(order);
  });

  it.each([
    ['the narrowest phone', 288, 140],
    ['the widest phone', 408, 200],
  ])('stands two tiles in a row on %s', (_phone, width, half) => {
    choice({ width });

    const cell = tile('Action').parentElement;

    expect(cell && getComputedStyle(cell).width).toBe(`${half}px`);
  });

  it('says how many titles each genre holds, to a reader who hears it too', () => {
    choice();

    expect(spoken()).toContain('Drama, 12 titles');
    expect(tile('Drama').textContent).toBe('Drama12 titles');
    expect(tile('Western').textContent).toBe('Western1 title');
  });

  it('hands over the genre pressed', () => {
    const onPick = choice();

    fireEvent.click(tile('Fantasy'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('fantasy');
  });

  it('puts every genre first where there is a whole to go back to', () => {
    const onPick = choice({ value: 'drama', all: 20 });

    fireEvent.click(tile('All'));

    expect(names()[0]).toBe('All');
    expect(tile('All').textContent).toBe('All20 titles');
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([
    ['drama', 'Drama, 12 titles'],
    [null, 'All, 20 titles'],
  ])('shows the one in force, %s', (value, name) => {
    choice({ value, all: 20 });

    const lit = screen.getAllByRole('button', { pressed: true });

    expect(lit.map((one) => one.getAttribute('aria-label'))).toEqual([name]);
  });

  it('claims nothing where a press opens the genre', () => {
    choice();

    expect(tile('Drama').getAttribute('aria-pressed')).toBeNull();
  });

  it('puts behind a genre the picture it is given', () => {
    choice({ artOf: (slug) => (slug === 'drama' ? '/drama.webp' : null) });

    const pictures = [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'));

    expect(pictures).toEqual(['/drama.webp']);
  });
});
