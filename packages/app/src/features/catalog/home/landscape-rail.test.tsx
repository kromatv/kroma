// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { Sidebar, Text } from '@kromatv/ui/kit';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import type { LandscapeTile } from '#app/shared/layout/landscape-tile';
import { LandscapeRail } from './landscape-rail.component';
import { startedFilm } from './row-entry.fixture';

const SHELL = testPlatform();

const tile = (over: Partial<LandscapeTile>): LandscapeTile => ({
  key: 'room-1',
  title: 'Dune',
  art: null,
  onPress: () => undefined,
  held: { kind: 'resume', item: startedFilm('itm_1', 0, 0).item },
  ...over,
});

afterEach(cleanup);

it('draws what a tile lays over its art inside the tile', () => {
  const over = <Text>Ana and Leo</Text>;

  render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <AppPlatformContext value={SHELL}>
          <LandscapeRail tiles={[tile({ over })]} />
        </AppPlatformContext>
      </Sidebar.Root>
    </I18nProvider>,
  );

  expect(
    within(screen.getByRole('button', { name: 'Dune' })).getByText('Ana and Leo'),
  ).toBeTruthy();
});
