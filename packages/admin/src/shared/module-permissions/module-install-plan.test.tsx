// @vitest-environment jsdom
import { StorePlan } from '@kromatv/client/modules';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { PlanBody, planSubtitle } from '#admin/shared/module-permissions/module-install-plan';
import { englishT } from '#admin/shared/module-permissions/module-permissions.fixture';
import { PermissionsSheet } from '#admin/shared/module-permissions/module-permissions-sheet.component';

const inputHost = createInputTestHost();

afterEach(cleanup);

const row = (id: string, name: string, permissions: Record<string, unknown>) => ({
  id: `tv.kroma.${id}`,
  name,
  version: '0.4.0',
  size: 4_000_000,
  requested: false,
  official: true,
  permissions,
});

const PLAN = StorePlan.parse({
  requested: 'tv.kroma.acquisition',
  modules: [
    row('indexer', 'Indexers', { net: { connect: [{ purpose: 'indexer', to: ['public'] }] } }),
    row('torrents', 'Torrents', {
      run: ['rqbit', 'curl'],
      net: { host: true, connect: [{ purpose: 'peers', to: ['public'] }] },
      fs: { read: ['downloads'], write: ['downloads'] },
    }),
    { ...row('acquisition', 'Acquisition', {}), requested: true },
    row('vpn', 'VPN', { run: ['wireproxy'], net: { host: true } }),
  ],
  optional: [
    {
      id: 'tv.kroma.vpn',
      name: 'VPN',
      version: '0.4.0',
      point: 'network',
      for: 'Indexers',
      suggested: true,
    },
  ],
  missing: [],
  totalSize: 16_000_000,
});

function show(include: string[] = ['tv.kroma.vpn'], picked: string[][] = []) {
  inputHost.render(
    <I18nProvider locale="fr">
      <PlanBody
        plan={PLAN}
        error={null}
        optional={PLAN.optional}
        include={include}
        onIncludeChange={(next) => picked.push(next)}
        icons={{}}
        installed={[]}
      />
      <PermissionsSheet />
    </I18nProvider>,
  );
}

it('lists every module once, with the optional one ticked in the same list', () => {
  show();

  expect(screen.getAllByText('VPN')).toHaveLength(1);
  expect(screen.getAllByText('Requis')).toHaveLength(2);
  expect(screen.getByText('Conseillé pour Indexers')).toBeTruthy();
  expect(screen.getByRole('checkbox', { checked: true })).toBeTruthy();
});

it('says once for every module what reaches past its isolation', () => {
  show();

  expect(screen.getByText('Ce que ces modules pourront faire')).toBeTruthy();
  expect(screen.getByText('2 modules ont un accès étendu')).toBeTruthy();
  expect(screen.getByText(/^VPN lance wireproxy sur votre serveur/)).toBeTruthy();
  expect(screen.queryByText('Accès étendu')).toBeNull();
  expect(screen.getByText('Accéder à Internet')).toBeTruthy();
  expect(screen.getByText('Détail par module')).toBeTruthy();
});

it('ticks an optional module into the install from its row', () => {
  const picked: string[][] = [];
  show([], picked);

  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('checkbox', { checked: false }));

  expect(picked).toEqual([['tv.kroma.vpn']]);
});

it('leaves a ticked optional module out of the install from its row', () => {
  const picked: string[][] = [];
  show(['tv.kroma.vpn'], picked);

  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('checkbox', { checked: true }));

  expect(picked).toEqual([[]]);
});

it('opens what each module declares in one press', async () => {
  show();

  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: 'Détail par module' }));

  expect(await screen.findByRole('heading', { name: 'Torrents' })).toBeTruthy();
});

const bytes = () => '16 MB';

it('counts what an install requires, and leaves the optional module out of it', () => {
  const t = englishT();

  expect(planSubtitle(PLAN, PLAN.optional, bytes, t)).toBe('With 2 required modules · 16 MB');
  expect(planSubtitle({ ...PLAN, totalSize: 0 }, PLAN.optional, bytes, t)).toBe(
    'With 2 required modules',
  );
});

const TORRENTS = {
  id: 'tv.kroma.torrents',
  name: 'Torrents',
  version: '0.6.33',
  requested: true,
  official: true,
  permissions: { run: ['rqbit'], net: { connect: [{ purpose: 'peers', to: ['public'] }] } },
  storage: { core: { read: ['downloads', 'users.email'] } },
  settings: { read: ['rqbitPort'] },
  helpers: {},
};

function showOne(module: Record<string, unknown>, installed: readonly AdminModule[] = []) {
  const plan = StorePlan.parse({
    requested: TORRENTS.id,
    modules: [module],
    optional: [],
    missing: [],
    totalSize: 0,
  });
  inputHost.render(
    <I18nProvider locale="fr">
      <PlanBody
        plan={plan}
        error={null}
        optional={[]}
        include={[]}
        onIncludeChange={() => {}}
        icons={{}}
        installed={installed}
      />
    </I18nProvider>,
  );
}

it('shows the account data a catalog row reaches before the module is installed', () => {
  showOne(TORRENTS);

  expect(screen.getByText('Lire les comptes')).toBeTruthy();
  expect(screen.getByText('Adresse e-mail')).toBeTruthy();
  expect(screen.getByText('Lire la base de données du serveur')).toBeTruthy();
});

it('says less for a row from a catalog that predates storage and settings', () => {
  const { storage: _s, settings: _t, helpers: _h, ...older } = TORRENTS;

  showOne(older);

  expect(screen.getByText('Accéder à Internet')).toBeTruthy();
  expect(screen.queryByText('Lire les comptes')).toBeNull();
});

it('calls a row with no permissions block isolated, and still shows the storage it declares', () => {
  const { permissions: _p, ...silent } = TORRENTS;

  showOne(silent);

  expect(screen.getByText('Isolé')).toBeTruthy();
  expect(screen.queryByText('Accéder à Internet')).toBeNull();
  expect(screen.getByText('Lire les comptes')).toBeTruthy();
});

it('calls a row that declares nothing isolated, since it gets no network', () => {
  const { permissions: _p, storage: _s, settings: _t, ...silent } = TORRENTS;

  showOne(silent);

  expect(screen.getByText('Isolé')).toBeTruthy();
  expect(screen.getByText("Ne déclare rien : il n'a ni réseau ni programme.")).toBeTruthy();
});

it('names where the module will appear, beside what it can do', () => {
  showOne({ ...TORRENTS, ui: { 'requests.detail': [{ id: 'search' }] } });

  expect(screen.getByRole('heading', { name: 'Où il apparaît' })).toBeTruthy();
  expect(screen.getByText("Détail d'une demande, dans Demandes")).toBeTruthy();
});

const installedTorrents = (): AdminModule => ({
  id: TORRENTS.id,
  name: TORRENTS.name,
  version: '0.6.32',
  schemaVersion: 3,
  enabled: true,
  removable: true,
  running: true,
  hasSidecar: true,
  permissions: TORRENTS.permissions,
  storage: TORRENTS.storage,
  settings: TORRENTS.settings,
  helpers: TORRENTS.helpers,
});

const updating = (change: Record<string, unknown>) => ({
  ...TORRENTS,
  installedVersion: '0.6.32',
  ...change,
});

it('names a setting an update reads that the installed version did not', () => {
  showOne(updating({ settings: { read: ['rqbitPort', 'namingCase'] } }), [installedTorrents()]);

  expect(screen.getByText('Lire les réglages du serveur')).toBeTruthy();
  expect(screen.queryByText('Cette version ne demande aucun nouvel accès.')).toBeNull();
});

it('names a point an update answers that the installed version did not', () => {
  showOne(updating({ contributes: [{ point: 'network-policy' }] }), [installedTorrents()]);

  expect(screen.getByText('Torrents répond désormais à network-policy.')).toBeTruthy();
  expect(screen.queryByText('Cette version ne demande aucun nouvel accès.')).toBeNull();
});

it('names a table an update takes out of the server database', () => {
  showOne(updating({ storage: { ...TORRENTS.storage, adopt: ['download_clients'] } }), [
    installedTorrents(),
  ]);

  expect(
    screen.getByText(
      'Torrents déplace download_clients de la base de données du serveur vers la sienne.',
    ),
  ).toBeTruthy();
});

it('says when an update comes from another registry than the installed version', () => {
  showOne(updating({ installedElsewhere: true }), [installedTorrents()]);

  expect(
    screen.getByText("Torrents n'a pas été installé depuis le registre qui propose cette version."),
  ).toBeTruthy();
  expect(screen.queryByText('Cette version ne demande aucun nouvel accès.')).toBeNull();
});

it('says an update that changes nothing asks for no new access', () => {
  showOne(updating({}), [installedTorrents()]);

  expect(screen.getByText('Cette version ne demande aucun nouvel accès.')).toBeTruthy();
});

it('says what access an update widens to', () => {
  const peers = [{ purpose: 'peers', to: ['public'] }];
  showOne(updating({ permissions: { run: ['rqbit'], net: { host: true, connect: peers } } }), [
    installedTorrents(),
  ]);

  expect(screen.getByText('Accès étendu')).toBeTruthy();
});

it('says that modules which only connect reach no further', () => {
  const plan = StorePlan.parse({
    requested: 'tv.kroma.indexer',
    modules: [
      {
        ...row('indexer', 'Indexers', { net: { connect: [{ purpose: 'a', to: ['public'] }] } }),
        requested: true,
      },
      row('trailers', 'Trailers', { net: { connect: [{ purpose: 'b', to: ['public'] }] } }),
    ],
    optional: [],
    missing: [],
    totalSize: 0,
  });
  inputHost.render(
    <I18nProvider locale="fr">
      <PlanBody
        plan={plan}
        error={null}
        optional={[]}
        include={[]}
        onIncludeChange={() => {}}
        icons={{}}
        installed={[]}
      />
    </I18nProvider>,
  );

  expect(screen.getByText('Aucun accès étendu')).toBeTruthy();
  expect(screen.getByText(/Les 2 modules/)).toBeTruthy();
});
