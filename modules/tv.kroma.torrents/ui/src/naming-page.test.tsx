// @vitest-environment jsdom

import {
  type AdminHostValue,
  AdminHostProvider,
  brandedId,
  useAdminHost,
} from '@kromatv/module-sdk';
import { moduleHost } from '@kromatv/module-sdk/testing';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, rowHolding } from '@kromatv/ui/testing';
import { act, cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import NamingPage from './naming-page.component';

const inputHost = createInputTestHost();

const LIBRARIAN: AdminHostValue['user'] = {
  id: brandedId('UserId').parse('u1'),
  email: 'admin@kroma.test',
  username: 'admin',
  permissions: ['library.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
};

const NAMING = {
  templates: {
    case: 'default',
    movieFolder: '{Movie Title} ({Release Year})',
    movieFile: '{Movie Title} ({Release Year}) {Quality Full}',
    seriesFolder: '{Series Title}',
    seasonFolder: 'Season {season:00}',
    episodeFile: '{Series Title} - S{season:00}E{episode:00}',
  },
  sample: { movie: 'Dune (2021)', episode: 'Severance - S02E03' },
};

function AsLibrarian({ children }: Readonly<{ children: ReactNode }>) {
  const host = useAdminHost();
  return <AdminHostProvider value={{ ...host, user: LIBRARIAN }}>{children}</AdminHostProvider>;
}

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
});

async function page() {
  const host = moduleHost({ 'GET /organize/naming': NAMING });
  await act(async () => {
    inputHost.render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <I18nProvider locale="en">
          <AsLibrarian>
            <NamingPage />
          </AsLibrarian>
        </I18nProvider>
      </KitProvider>,
      { wrapper: host.wrapper },
    );
  });
}

describe('the naming page', () => {
  it('sets the tokens button on the pattern label line, never beside the pattern', async () => {
    await page();

    const [tokens] = await screen.findAllByLabelText('naming.tokens');
    const labelLine = tokens ? rowHolding(tokens, 'naming.movieFolder') : null;

    expect(labelLine).not.toBeNull();
    expect(labelLine?.textContent).not.toContain('{Movie Title}');
  });

  it('gives each pattern the full width, with no button on its line', async () => {
    await page();

    const pattern = await screen.findByDisplayValue('{Movie Title} ({Release Year})');

    expect(rowHolding(pattern, 'naming.tokens')).toBeNull();
    expect(screen.getAllByLabelText('naming.tokens')).toHaveLength(5);
  });
});
