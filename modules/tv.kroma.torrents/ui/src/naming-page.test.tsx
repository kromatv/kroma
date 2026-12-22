// @vitest-environment jsdom

import { rowHolding } from '@kromatv/ui/testing';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fill, measure, mount, open, press, pressOn } from './module-stage.fixture';
import NamingPage from './naming-page.component';

const TEMPLATES = {
  case: 'default',
  movieFolder: '{Movie Title} ({Release Year})',
  movieFile: '{Movie Title} ({Release Year}) {Quality Full}',
  seriesFolder: '{Series Title}',
  seasonFolder: 'Season {season:00}',
  episodeFile: '{Series Title} - S{season:00}E{episode:00}',
};

const NAMING = {
  templates: TEMPLATES,
  sample: { movie: 'Dune (2021)', episode: 'Severance - S02E03' },
};

const LIBRARIAN = ['library.manage'];

function page(answers = {}) {
  return open(<NamingPage />, {
    permissions: LIBRARIAN,
    answers: { 'GET /organize/naming': NAMING, ...answers },
  });
}

afterEach(cleanup);

describe('the naming page', () => {
  it('turns away a user who may not manage the library', async () => {
    await open(<NamingPage />, { answers: { 'GET /organize/naming': NAMING } });

    expect(screen.getByText('modules.accessDenied')).toBeTruthy();
    expect(screen.queryByText('admin.namingTitle')).toBeNull();
  });

  it('holds the shape of the page while the templates load', () => {
    mount(<NamingPage />, { permissions: LIBRARIAN });

    expect(screen.getByLabelText('common.loading')).toBeTruthy();
  });

  it('says the page failed when the templates cannot be read', async () => {
    await open(<NamingPage />, { permissions: LIBRARIAN });

    expect(screen.getByText('modules.loadFailed')).toBeTruthy();
  });

  it('sets the tokens button on the pattern label line, never beside the pattern', async () => {
    await page();

    const [tokens] = screen.getAllByLabelText('naming.tokens');
    const labelLine = tokens ? rowHolding(tokens, 'naming.movieFolder') : null;

    expect(labelLine).not.toBeNull();
    expect(labelLine?.textContent).not.toContain('{Movie Title}');
  });

  it('gives each pattern the full width, with no button on its line', async () => {
    await page();

    const pattern = screen.getByDisplayValue('{Movie Title} ({Release Year})');

    expect(rowHolding(pattern, 'naming.tokens')).toBeNull();
    expect(screen.getAllByLabelText('naming.tokens')).toHaveLength(5);
  });

  it('shows what the stored templates make of a film and an episode', async () => {
    await page();

    expect(screen.getByText('Dune (2021)')).toBeTruthy();
    expect(screen.getByText('Severance - S02E03')).toBeTruthy();
  });

  it('redraws the sample once the typing settles, from the last pattern alone', async () => {
    const host = await page({
      'POST /organize/sample': { movie: 'Dune', episode: 'Severance' },
    });

    fill('naming.movieFolder', '{Movie Title} (');
    fill('naming.movieFolder', '{Movie Title}');

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(host.requests.filter(({ route }) => route === 'POST /organize/sample')).toEqual([
      {
        route: 'POST /organize/sample',
        body: { ...TEMPLATES, movieFolder: '{Movie Title}' },
      },
    ]);
  });

  it('keeps the last sample when a pattern cannot be rendered', async () => {
    const host = await page({ 'POST /organize/sample': new Error('bad token') });

    fill('naming.movieFolder', '{Nope}');

    await waitFor(() =>
      expect(host.requests.map(({ route }) => route)).toContain('POST /organize/sample'),
    );
    expect(screen.getByText('Dune (2021)')).toBeTruthy();
  });

  it('saves the edited patterns and the case, then says so', async () => {
    const host = await page({ 'PUT /organize/naming': null });

    fill('naming.seasonFolder', 'S{season:00}');
    await pressOn(screen.getByRole('combobox'));
    await pressOn(screen.getByRole('option', { name: 'naming.caseLower' }));
    await press('common.save');

    expect(screen.getByText('common.saved')).toBeTruthy();
    expect(host.requests).toContainEqual({
      route: 'PUT /organize/naming',
      body: { ...TEMPLATES, seasonFolder: 'S{season:00}', case: 'lower' },
    });
  });

  it('takes the saved word back at the next edit', async () => {
    await page({ 'PUT /organize/naming': null });

    await press('common.save');
    fill('naming.seasonFolder', 'S{season:00}');

    expect(screen.queryByText('common.saved')).toBeNull();
  });

  it('says why the templates were not saved', async () => {
    await page({ 'PUT /organize/naming': new Error('unknown token {Nope}') });

    await press('common.save');

    expect(screen.getByText('unknown token {Nope}')).toBeTruthy();
    expect(screen.queryByText('common.saved')).toBeNull();
  });

  it('writes in the pattern what the token picker inserts', async () => {
    await page();

    const seasonTokens = screen.getAllByLabelText('naming.tokens')[3];
    await pressOn(seasonTokens ?? document.body);
    measure();
    await press('{Episode Title}');

    expect(screen.getAllByDisplayValue('Season {season:00}{Episode Title}')).toHaveLength(2);
    expect(screen.getByText('· naming.seasonFolder')).toBeTruthy();
  });
});
