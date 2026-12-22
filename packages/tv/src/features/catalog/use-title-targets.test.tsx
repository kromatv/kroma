// @vitest-environment jsdom

import type { Show, ShowDetail } from '@kromatv/client/media';
import { ShowId } from '@kromatv/client/media';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogClient, openCatalog, pick } from '#tv/features/catalog/catalog-stage.fixture';
import { useOpenShow } from '#tv/features/catalog/use-title-targets.hook';
import { show } from '#tv/shared/media.fixtures';

const SILO = show({ id: 's1', title: 'Silo' });

function OpenSilo() {
  const openShow = useOpenShow();
  return (
    <button type="button" onClick={() => openShow(ShowId.parse('s1'))}>
      Silo
    </button>
  );
}

function open(shows: Show[], detail: () => Promise<ShowDetail>) {
  const client = catalogClient({ media: { show: detail } });
  return openCatalog({ screens: { home: OpenSilo }, client, connection: { shows } }, (nav) =>
    nav.go('home'),
  );
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(cleanup);

describe('opening a series from its id', () => {
  it('goes to the copy already loaded without asking the server', async () => {
    const detail = vi.fn(() => Promise.resolve({ show: SILO, seasons: [] }));
    const { nav } = await open([SILO], detail);

    await pick('Silo');

    expect(nav().route).toEqual({ name: 'show', params: { show: SILO } });
    expect(detail).not.toHaveBeenCalled();
  });

  it('asks the server for one that is not loaded', async () => {
    const other = show({ id: 's2', title: 'From' });
    const { nav } = await open([other], () => Promise.resolve({ show: SILO, seasons: [] }));

    await pick('Silo');

    expect(nav().route).toEqual({ name: 'show', params: { show: SILO } });
  });

  it('stays where it is when the server has none', async () => {
    const { nav } = await open([], () => Promise.reject(new Error('gone')));

    await pick('Silo');

    expect(nav().route.name).toBe('home');
  });
});
