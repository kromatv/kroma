import { fakeClient } from '@kromatv/client/test';
import { createInputTestHost, layout, onScreen } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TvReading } from '#tv/features/reading/tv-reading.component';
import { TvClientProvider, TvNavProvider, TvOutlet } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';

const inputHost = createInputTestHost();

const PLOT = 'A duke takes a desert planet.';

const ROUTES = [
  { name: 'home' },
  { name: 'reading', params: { kicker: 'Movie', title: 'Dune', text: PLOT } },
];

function open() {
  sessionStorage.setItem('kroma:dev-nav', JSON.stringify(ROUTES));
  inputHost.render(
    onScreen(
      <TvClientProvider client={fakeClient({})}>
        <TvNavProvider screens={stubScreens({ reading: TvReading })}>
          <TvOutlet />
        </TvNavProvider>
      </TvClientProvider>,
      { remote: true },
    ),
  );
}

const page = () => screen.getByRole('region', { name: 'Dune' });

function measure(content: number) {
  const scroller = page().firstElementChild;
  const inner = scroller?.firstElementChild;
  if (!scroller || !inner) {
    throw new Error('the text holds no scroller');
  }
  layout(scroller, { width: 1160, height: 700 });
  layout(inner, { width: 1160, height: content });
}

it('shows the whole text under where it comes from', () => {
  open();

  expect(screen.getByText('Movie')).toBeTruthy();
  expect(screen.getByText('Dune')).toBeTruthy();
  expect(screen.getByText(PLOT)).toBeTruthy();
});

it('starts on a text longer than the page, so that Down scrolls it', () => {
  open();

  measure(1400);

  expect(document.activeElement).toBe(page());
});

it('is no stop for a text that fits the page', () => {
  open();

  measure(400);

  expect(document.activeElement).not.toBe(page());
});

it('goes back to the page it was opened from', () => {
  open();

  fireEvent.keyDown(screen.getByRole('main'), { key: 'Escape' });

  expect(screen.getByText('screen:home')).toBeTruthy();
});
