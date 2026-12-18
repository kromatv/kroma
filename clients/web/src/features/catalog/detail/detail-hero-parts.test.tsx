// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, it } from 'vitest';
import { HeroFields, HeroTitle } from './detail-hero-parts.component';

afterEach(() => {
  cleanup();
  windowWidth(0);
});

it('shows the original title under the title when the two differ', () => {
  render(<HeroTitle title="Spirited Away" originalTitle="千と千尋の神隠し" />);

  expect(screen.getByRole('heading', { name: 'Spirited Away' })).toBeTruthy();
  expect(screen.getByText('千と千尋の神隠し')).toBeTruthy();
});

it('shows the title alone when the original title is the same but for its case', () => {
  render(<HeroTitle title="Das Boot" originalTitle=" das boot " />);

  expect(screen.getAllByText(/das boot/i)).toHaveLength(1);
});

it('shows the title alone when there is no original title', () => {
  render(<HeroTitle title="Heat" originalTitle={null} />);

  expect(screen.getAllByText('Heat')).toHaveLength(1);
});

function fields(props: ComponentProps<typeof HeroFields>) {
  return render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <HeroFields {...props} />
      </Sidebar.Root>
    </I18nProvider>,
  );
}

it('names the studios that made the title after its audio and subtitles', () => {
  fields({
    audio: 'English',
    subtitles: 'French',
    studios: ['Regency Enterprises', 'Forward Pass'],
  });

  expect(screen.getByText('Audio')).toBeTruthy();
  expect(screen.getByText('Subtitles')).toBeTruthy();
  expect(screen.getByText('Studios')).toBeTruthy();
  expect(screen.getByText('Regency Enterprises, Forward Pass')).toBeTruthy();
});

it('says studio for a title one studio made, and leaves out what is not known', () => {
  fields({ studios: ['A24'] });

  expect(screen.getByText('Studio')).toBeTruthy();
  expect(screen.getByText('A24')).toBeTruthy();
  expect(screen.queryByText('Audio')).toBeNull();
});

it('shows nothing when no field is known', () => {
  const { container } = fields({ studios: [] });

  expect(container.textContent).toBe('');
});

it('names the countries and the language a title was made in for the reader', () => {
  fields({ countries: ['FR', 'Atlantis'], originalLanguage: 'fr' });

  expect(screen.getByText('Countries')).toBeTruthy();
  expect(screen.getByText('France, Atlantis')).toBeTruthy();
  expect(screen.getByText('Original language')).toBeTruthy();
  expect(screen.getByText('French')).toBeTruthy();
});

it('says country for one, and leaves out the language TMDB says a title has none of', () => {
  fields({ countries: ['JP'], originalLanguage: 'xx' });

  expect(screen.getByText('Country')).toBeTruthy();
  expect(screen.getByText('Japan')).toBeTruthy();
  expect(screen.queryByText('Original language')).toBeNull();
});

it.each([
  [['Christmas', 'Seen at Cannes'], 'Tags', 'Christmas, Seen at Cannes'],
  [['Christmas'], 'Tag', 'Christmas'],
])('names the tags %j under %s, after the language the title was made in', (tags, label, value) => {
  fields({ originalLanguage: 'fr', tags });

  const names = screen.getAllByText(/./).map((node) => node.textContent);
  expect(names).toEqual(['Original language', 'French', label, value]);
});

const EVERY_FIELD = {
  audio: 'English',
  subtitles: 'French',
  studios: ['A24'],
  countries: ['US'],
  originalLanguage: 'en',
};

function audioCell(): HTMLElement {
  const cell = screen.getByText('Audio').parentElement?.parentElement;
  if (!cell) {
    throw new Error('the audio field has no cell');
  }
  return cell;
}

function lineLengths(): number[] {
  const grid = audioCell().parentElement?.parentElement;
  return [...(grid?.children ?? [])].map((line) => line.children.length);
}

it('sets the fields in two columns that line up on a phone', () => {
  windowWidth(390);

  fields(EVERY_FIELD);

  expect(lineLengths()).toEqual([2, 2, 1]);
  expect(getComputedStyle(audioCell()).width).toBe('50%');
});

it('sets every field on one line on a wide screen', () => {
  windowWidth(1440);

  fields(EVERY_FIELD);

  expect(lineLengths()).toEqual([5]);
  expect(getComputedStyle(audioCell()).minWidth).toBe('20%');
});

it('lets a long list of studios run on past its column while the line has room', () => {
  windowWidth(1440);

  fields({ studios: ['FilmNation Entertainment', 'Lava Bear Films', '21 Laps Entertainment'] });

  const cell = screen.getByText('Studios').parentElement?.parentElement;
  const style = cell ? getComputedStyle(cell) : null;
  expect([style?.width, style?.minWidth, style?.flexShrink]).toEqual(['auto', '20%', '1']);
});

it('spreads the lines that wrap across the whole width, in columns that line up', () => {
  windowWidth(1440);

  fields({ ...EVERY_FIELD, tags: ['Christmas'] });

  expect(lineLengths()).toEqual([3, 3]);
  expect(getComputedStyle(audioCell()).width).toMatch(/^33\.33/);
});

it('balances the lines when the fields do not fit on one', () => {
  windowWidth(1024);

  fields(EVERY_FIELD);

  expect(lineLengths()).toEqual([3, 2]);
});
