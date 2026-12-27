import { moduleHost } from '__SDK__/testing';
import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import __PAGE__ from './__SLUG__-page';

const FILMS = {
  id: 'films',
  name: 'Films',
  kind: 'movie',
  folders: ['/media/films'],
  itemCount: 12,
  sizeBytes: 0,
  lastScan: null,
  autoScan: true,
};

it('lists each library with how many titles it holds', async () => {
  const host = moduleHost({ 'GET /admin/libraries': { libraries: [FILMS] } });

  await act(async () => render(<__PAGE__ />, host));

  expect(await screen.findByText('Films')).toBeTruthy();
  expect(screen.getByText('page.titles {"count":12}')).toBeTruthy();
});
