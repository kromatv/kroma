import { Season } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { openCatalog, pick } from '#tv/features/catalog/catalog-stage.fixture';
import { SeasonAbout } from '#tv/features/catalog/detail/season-about.component';
import { cutText, seenText } from '#tv/features/catalog/long-text.fixture';

const SUMMARY = 'Aang looks for an earthbender.';

function about(season: Partial<Season>) {
  const Screen = () => (
    <SeasonAbout season={Season.parse({ number: 2, episodes: [], ...season })} showTitle="Avatar" />
  );
  return openCatalog({ screens: { home: Screen } }, (nav) => nav.go('home'));
}

it('shows the name of the season on screen and its summary', async () => {
  await about({ name: 'Book Two: Earth', overview: SUMMARY });

  expect(screen.getByText('Book Two: Earth')).toBeTruthy();
  expect(seenText(SUMMARY)).toBeTruthy();
});

it('names a season with a summary and no name of its own by its number', async () => {
  await about({ overview: SUMMARY });

  expect(screen.getByText('Season 2')).toBeTruthy();
});

it('opens the whole of a summary it cuts, under the name of the series', async () => {
  const { nav } = await about({ name: 'Book Two: Earth', overview: SUMMARY });
  cutText(SUMMARY);

  await pick(SUMMARY);

  expect(nav().route).toEqual({
    name: 'reading',
    params: { kicker: 'Avatar', title: 'Book Two: Earth', text: SUMMARY },
  });
});

it('shows nothing for a season with neither a name nor a summary of its own', async () => {
  const { container } = await about({});

  expect(container.textContent).toBe('');
});
