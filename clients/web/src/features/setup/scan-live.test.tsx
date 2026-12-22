// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { ScanFeed } from './scan-feed';
import { ScanLive } from './scan-live.component';
import { showScreen } from './setup-screen.fixture';

const POSTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => `http://kroma.test/${name}.jpg`);

function show(feed: Partial<ScanFeed>) {
  return showScreen(
    <ScanLive feed={{ found: 0, matched: 0, phase: 'reading', posters: [], ...feed }} />,
  );
}

const sources = () => [...document.querySelectorAll('img')].map((image) => image.src);

it('says the folders are being read, with no share of a library nobody counted yet', async () => {
  await show({});

  const bar = screen.getByRole('progressbar', { name: 'Reading your folders…' });
  expect(bar.getAttribute('aria-valuenow')).toBe('0');
  expect(screen.getByText('0 of 0 matched')).toBeTruthy();
  expect(sources()).toEqual([]);
});

it('says how many of the titles it found are matched', async () => {
  await show({ found: 1200, matched: 300, phase: 'matching' });

  const bar = screen.getByRole('progressbar', { name: 'Matching your titles…' });
  expect(bar.getAttribute('aria-valuenow')).toBe('25');
  expect(screen.getByText((1200).toLocaleString())).toBeTruthy();
  expect(screen.getByText('titles found')).toBeTruthy();
  expect(screen.getByText('300 of 1200 matched')).toBeTruthy();
});

it('says the library is ready once every title is matched', async () => {
  await show({ found: 3, matched: 3, phase: 'ready' });

  const bar = screen.getByRole('progressbar', { name: 'Your library is ready' });
  expect(bar.getAttribute('aria-valuenow')).toBe('100');
  expect(screen.getByText('Your library is ready')).toBeTruthy();
});

it('shows the six newest posters, and no more', async () => {
  await show({ posters: POSTERS });

  expect(sources()).toEqual(POSTERS.slice(0, 6));
});

it('keeps an empty place for each poster still to come', async () => {
  await show({ posters: POSTERS.slice(0, 2) });

  const strip = document.querySelector('img')?.parentElement;
  expect(strip?.children).toHaveLength(6);
  expect(sources()).toEqual(POSTERS.slice(0, 2));
});
