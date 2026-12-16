// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import {
  ConsentPlaces,
  DetailPlaces,
  ModulePlacesSection,
} from '#admin/shared/module-permissions/module-places-section.component';

const inputHost = createInputTestHost();

afterEach(cleanup);

const TORRENTS = {
  id: 'tv.kroma.torrents',
  name: 'Torrents',
  translations: { fr: { name: 'Téléchargements' } },
};

const SUBTITLES = {
  id: 'tv.kroma.subtitles',
  name: 'Subtitles',
  ui: { 'title.actions': [{ id: 'find' }] },
  contributes: [{ point: 'home-row' }],
};

const installedSubtitles = (): AdminModule => ({
  ...SUBTITLES,
  version: '1.0.0',
  schemaVersion: 3,
  enabled: true,
  removable: true,
  running: true,
  hasSidecar: true,
});

function show(locale: 'en' | 'fr', node: ReactNode) {
  inputHost.render(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

const placeTexts = () =>
  screen.queryAllByText(/menu|page|Rows|Another/).map((node) => node.textContent);

it('says once for every module of an install where they will appear', () => {
  const engine = { id: 'tv.kroma.rqbit', name: 'rqbit', ui: { 'tv.kroma.torrents/client': [] } };

  show(
    'en',
    <ConsentPlaces rows={[SUBTITLES, TORRENTS, engine]} installed={[]} updating={false} />,
  );

  expect(screen.getByRole('heading', { name: 'Where these modules appear' })).toBeTruthy();
  expect(placeTexts()).toEqual([
    'Rows on the home page',
    'More menu of a film or show',
    'Torrents page',
  ]);
});

it('lists for an update only where this version adds the module', () => {
  const next = {
    ...SUBTITLES,
    installedVersion: '1.0.0',
    ui: { ...SUBTITLES.ui, 'episode.actions': [{ id: 'find' }] },
  };

  show('en', <ConsentPlaces rows={[next]} installed={[installedSubtitles()]} updating />);

  expect(screen.getByRole('heading', { name: 'Where it will also appear' })).toBeTruthy();
  expect(placeTexts()).toEqual(['More menu of an episode']);
});

it('says nothing of an install whose modules fill no place', () => {
  show('en', <ConsentPlaces rows={[TORRENTS]} installed={[]} updating={false} />);

  expect(screen.queryByRole('heading')).toBeNull();
});

it('lists on a module page where it shows up, naming another module in the reader’s language', () => {
  const source = { ui: { 'tv.kroma.torrents/client': [], 'x.acme.later': [] } };

  show('fr', <ModulePlacesSection source={source} known={[TORRENTS]} />);

  expect(screen.getByText('Où il apparaît')).toBeTruthy();
  expect(screen.getByText('Page de Téléchargements')).toBeTruthy();
  expect(screen.getByText(/^Autre endroit\s: x\.acme\.later$/)).toBeTruthy();
});

it('lists on an installed module’s page the places it fills as installed', () => {
  const subtitles = installedSubtitles();

  show(
    'en',
    <DetailPlaces
      installed={subtitles}
      entry={undefined}
      all={[subtitles]}
      catalog={{ modules: [] }}
    />,
  );

  expect(placeTexts()).toEqual(['Rows on the home page', 'More menu of a film or show']);
});

it('leaves the section out for a module the page knows nothing of yet', () => {
  show('en', <DetailPlaces installed={undefined} entry={undefined} all={[]} catalog={null} />);

  expect(screen.queryByText('Where it appears')).toBeNull();
});
