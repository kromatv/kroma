// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { cleanup, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, expect, it, vi } from 'vitest';
import { showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { BrowserTitleMenu, openTitle, TitleLink } from './title-link.component';

afterEach(cleanup);

it("is a real link to a film's page or to a show's", async () => {
  await showOnStage(
    <>
      <TitleLink type="movie" id="dune">
        <Text>Dune</Text>
      </TitleLink>
      <TitleLink type="show" id="silo">
        <Text>Silo</Text>
      </TitleLink>
    </>,
    { runtime: createWebTestRuntime({}) },
  );

  const pages = screen.getAllByRole('link').map((link) => link.getAttribute('href'));

  expect(pages).toEqual(['/movies/dune', '/shows/silo']);
});

it("goes to a film's page or to a show's from a press", async () => {
  const navigate = vi.fn(async () => undefined);

  openTitle({ navigate }, { type: 'movie', id: 'dune' });
  openTitle({ navigate }, { type: 'show', id: 'silo' });

  expect(navigate.mock.calls).toEqual([
    [{ to: '/movies/$id', params: { id: 'dune' } }],
    [{ to: '/shows/$id', params: { id: 'silo' } }],
  ]);
});

it('leaves a tile without a menu of ours, since its link opens the browser one', () => {
  render(
    <BrowserTitleMenu title={{ kind: 'movie', id: ItemId.parse('dune'), name: 'Dune' }}>
      {(hold) => <p>{hold ? 'a menu' : 'no menu'}</p>}
    </BrowserTitleMenu>,
  );

  expect(screen.getByText('no menu')).toBeTruthy();
});
