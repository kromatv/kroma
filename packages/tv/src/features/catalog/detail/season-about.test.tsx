// @vitest-environment jsdom
import { Season } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { SeasonAbout } from './season-about.component';

function about(season: Partial<Season>) {
  return render(
    onScreen(
      <I18nProvider locale="en">
        <SeasonAbout season={Season.parse({ number: 2, episodes: [], ...season })} />
      </I18nProvider>,
    ),
  );
}

afterEach(cleanup);

it('shows the name of the season on screen and its summary', () => {
  about({ name: 'Book Two: Earth', overview: 'Aang looks for an earthbender.' });

  expect(screen.getByText('Book Two: Earth')).toBeTruthy();
  expect(screen.getByText('Aang looks for an earthbender.')).toBeTruthy();
});

it('names a season with a summary and no name of its own by its number', () => {
  about({ overview: 'Aang looks for an earthbender.' });

  expect(screen.getByText('Season 2')).toBeTruthy();
});

it('shows nothing for a season with neither a name nor a summary of its own', () => {
  const { container } = about({});

  expect(container.textContent).toBe('');
});
