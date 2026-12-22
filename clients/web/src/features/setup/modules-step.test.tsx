// @vitest-environment jsdom
import { StoreCatalog } from '@kromatv/client/modules';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModulesStep } from './modules-step.component';
import { useSetupPicks } from './setup-picks.component';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { press, showStep } from './setup-screen.fixture';

const REMOTE = 'Remote access';
const DISCOVERY = 'mDNS discovery';
const NONE = 'No module is on offer right now. You find them later under Admin, Modules.';

const modules = { fetchStoreCatalog: vi.fn() };
const moves = { onBack: vi.fn(), onContinue: vi.fn() };

const row = (id: string, words: Record<string, unknown>) => ({
  id,
  version: '1.0.0',
  library: false,
  dependencies: {},
  optionalDependencies: {},
  contributes: [],
  consumes: [],
  size: 2048,
  updateAvailable: false,
  compatible: true,
  source: 'Official',
  official: true,
  ...words,
});

const MDNS = {
  name: DISCOVERY,
  description: 'mDNS advertising',
  permissions: { net: { discovery: ['mdns'] } },
};

const REMOTE_WORDS = {
  name: REMOTE,
  description: 'Public HTTPS access',
  tagline: 'Watch away from home.',
  translations: { fr: { name: 'Accès à distance', tagline: 'Regardez loin de chez vous.' } },
  permissions: { run: ['cloudflared'] },
  contributes: [{ point: 'home-row' }],
  ui: { 'tv.kroma.mdns/devices': [{ id: 'devices' }] },
};

function catalog({ remote = {}, mdns = {}, setup = ['tv.kroma.remote', 'tv.kroma.mdns'] } = {}) {
  return StoreCatalog.parse({
    schema: 2,
    serverVersion: '0.1.40',
    registryUrl: 'https://modules.kroma.tv/registry.json',
    registries: [],
    setup,
    modules: [
      row('tv.kroma.mdns', { ...MDNS, ...mdns }),
      row('tv.kroma.remote', { ...REMOTE_WORDS, ...remote }),
      row('tv.kroma.roku', { name: 'Roku', description: 'Not offered' }),
    ],
  });
}

function LeaveSetup() {
  const { start } = useSetupPicks();
  return (
    <button type="button" onClick={start}>
      Apply the choices
    </button>
  );
}

function show(locale: 'en' | 'fr' = 'en') {
  return showStep(
    <>
      <ModulesStep {...moves} />
      <LeaveSetup />
    </>,
    { modules, locale },
  );
}

const offer = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) });
const isTicked = (name: string) => offer(name).getAttribute('aria-checked') === 'true';

beforeEach(() => {
  vi.resetAllMocks();
  modules.fetchStoreCatalog.mockResolvedValue(catalog());
});

describe('what the modules step offers', () => {
  it('is what the registry lists, in its order, each in its own words', async () => {
    await show('fr');

    const remote = screen.getByText('Accès à distance');
    const discovery = screen.getByText(DISCOVERY);

    expect(
      remote.compareDocumentPosition(discovery) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText('Regardez loin de chez vous.')).toBeTruthy();
    expect(screen.getByText('mDNS advertising')).toBeTruthy();
    expect(screen.queryByText('Roku')).toBeNull();
  });

  it('names what each offer reaches', async () => {
    await show('fr');

    expect(screen.getByText(/^Accès à\s: Programmes lancés sur le serveur$/)).toBeTruthy();
    expect(screen.getByText(/^Accès à\s: Réseau local$/)).toBeTruthy();
  });

  it('reads in English where a module speaks no other language', async () => {
    await show();

    expect(screen.getByText('Watch away from home.')).toBeTruthy();
    expect(screen.getByText('Access to: Local network')).toBeTruthy();
  });

  it('names where an offer will appear, and nothing for one that fills no place', async () => {
    await show();

    expect(
      screen.getByText('Appears in: Rows on the home page and mDNS discovery page'),
    ).toBeTruthy();
    expect(screen.getAllByText(/^Appears in/)).toHaveLength(1);
  });

  it('says how much an offer downloads, and what comes with it', async () => {
    modules.fetchStoreCatalog.mockResolvedValue(
      catalog({ remote: { dependencies: { 'tv.kroma.mdns': '^1.0.0' } } }),
    );

    await show();

    expect(screen.getByText('4 KB · with mDNS discovery')).toBeTruthy();
    expect(screen.getByText('2 KB')).toBeTruthy();
  });

  it('shows the picture of a module that has one', async () => {
    const icon = 'https://modules.kroma.tv/remote.svg';
    modules.fetchStoreCatalog.mockResolvedValue(catalog({ remote: { icon } }));

    await show();

    expect([...document.querySelectorAll('img')].map((image) => image.src)).toEqual([icon]);
  });

  it('is not known while the registry is being read', async () => {
    modules.fetchStoreCatalog.mockReturnValue(pendingAnswer().promise);

    await show();

    expect(screen.getByRole('heading', { name: 'What else should this server do?' })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText(NONE)).toBeNull();
  });

  it('is nothing when the registry offers nothing', async () => {
    modules.fetchStoreCatalog.mockResolvedValue(catalog({ setup: [] }));

    await show();

    expect(screen.getByText(NONE)).toBeTruthy();
  });

  it('is nothing when the registry cannot be read', async () => {
    modules.fetchStoreCatalog.mockRejectedValue(new Error('offline'));

    await show();

    expect(screen.getByText(NONE)).toBeTruthy();
  });
});

describe('what the owner chooses on the modules step', () => {
  it('is a module to install, which they may take back', async () => {
    await show();
    expect(isTicked(REMOTE)).toBe(false);

    await press(new RegExp(REMOTE), 'checkbox');

    expect(isTicked(REMOTE)).toBe(true);
    expect(isTicked(DISCOVERY)).toBe(false);
    expect(screen.getByText('1 to install · 2 KB')).toBeTruthy();

    await press(new RegExp(REMOTE), 'checkbox');

    expect(isTicked(REMOTE)).toBe(false);
    expect(screen.queryByText(/to install/)).toBeNull();
  });

  it('is a module to take out, among the ones the server holds', async () => {
    modules.fetchStoreCatalog.mockResolvedValue(catalog({ mdns: { installedVersion: '1.0.0' } }));
    await show();
    expect(isTicked(DISCOVERY)).toBe(true);
    expect(within(offer(DISCOVERY)).getByText('Installed')).toBeTruthy();

    await press(new RegExp(DISCOVERY), 'checkbox');

    expect(isTicked(DISCOVERY)).toBe(false);
    expect(within(offer(DISCOVERY)).getByText('Will be uninstalled')).toBeTruthy();
    expect(screen.getByText('1 to uninstall')).toBeTruthy();
    expect(screen.queryByText(/to install/)).toBeNull();

    await press(new RegExp(DISCOVERY), 'checkbox');

    expect(isTicked(DISCOVERY)).toBe(true);
    expect(screen.queryByText('1 to uninstall')).toBeNull();
  });

  it('cannot be a module this server does not run, which says why', async () => {
    const reason = 'Needs KROMA 9.';
    modules.fetchStoreCatalog.mockResolvedValue(catalog({ remote: { compatible: false, reason } }));

    await show();

    expect(screen.getByText(reason)).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: new RegExp(REMOTE) })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('may take out a module the server holds and no longer runs', async () => {
    modules.fetchStoreCatalog.mockResolvedValue(
      catalog({ mdns: { compatible: false, installedVersion: '1.0.0' } }),
    );
    await show();

    await press(new RegExp(DISCOVERY), 'checkbox');

    expect(screen.getByText('1 to uninstall')).toBeTruthy();
  });

  it('can no longer change for a module that is on its way', async () => {
    await show();
    await press(new RegExp(REMOTE), 'checkbox');

    await press('Apply the choices');

    expect(screen.getByText('Installing…')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: new RegExp(REMOTE) })).toBeNull();
    expect(screen.queryByText(/to install/)).toBeNull();
  });
});

it('goes on and back', async () => {
  await show();

  await press('Continue');
  await press('Back');

  expect(moves.onContinue).toHaveBeenCalledTimes(1);
  expect(moves.onBack).toHaveBeenCalledTimes(1);
});
