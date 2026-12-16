// @vitest-environment jsdom
import { StoreModule } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';
import { render } from '@testing-library/react';
import { createElement, Fragment } from 'react';
import { describe, expect, it } from 'vitest';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { identityOf, metaRowsFor } from '#admin/features/modules/module-identity';

const key = (message: MessageKey): string => message;

const held = (manifest: Partial<AdminModule> = {}): AdminModule => ({
  id: 'tv.kroma.remote',
  name: 'Remote access',
  version: '0.3.32',
  description: 'Held on this server',
  enabled: true,
  removable: true,
  running: true,
  hasSidecar: true,
  ...manifest,
});

const listed = (row: Record<string, unknown> = {}) =>
  StoreModule.parse({
    id: 'tv.kroma.remote',
    name: 'Remote access (catalog)',
    version: '0.3.40',
    description: 'Listed in the catalog',
    translations: { fr: { name: 'Accès à distance' } },
    library: false,
    dependencies: {},
    optionalDependencies: {},
    contributes: [],
    consumes: [],
    updateAvailable: true,
    compatible: true,
    source: 'Official',
    ...row,
  });

function rowsOf(row: Record<string, unknown>) {
  const facts = { installed: held(), entry: listed(row), update: false, version: '1.0.0' };
  return new Map(metaRowsFor(key, facts));
}

describe('metaRowsFor', () => {
  it('names the registry a module comes from', () => {
    const rows = rowsOf({ source: 'official' });

    expect(rows.get('admin.modulesSource')).toBe('official');
  });

  it("names the official registry in the reader's words", () => {
    const rows = rowsOf({ source: 'Official' });

    expect(rows.get('admin.modulesSource')).toBe('admin.modulesOfficial');
  });

  it('names the oldest server a module runs on', () => {
    const rows = rowsOf({ engines: { server: '>=0.1.39' } });

    expect(rows.has('admin.modulesMinServer')).toBe(true);
  });

  it('shows the installed version and the one an update brings', () => {
    const facts = { installed: held(), entry: listed(), update: true, version: '0.3.32' };

    const rows = new Map(metaRowsFor(key, facts));

    const version = render(createElement(Fragment, null, rows.get('admin.modulesVersion')));
    expect(version.container.textContent).toBe('v0.3.32 → v0.3.40');
  });

  it('names the engines of a module the catalog does not list', () => {
    const facts = {
      installed: held({ engines: { server: '0.1.39', 'tv.kroma.vpn': '>=0.2.0' } }),
      entry: undefined,
      update: false,
      version: undefined,
    };

    const rows = new Map(metaRowsFor(key, facts));

    expect([...rows.entries()]).toEqual([
      ['admin.modulesVersion', 'v?'],
      ['admin.modulesMinServer', '≥ 0.1.39'],
      ['tv.kroma.vpn', '≥ 0.2.0'],
    ]);
  });

  it('says nothing of a platform, since one bundle runs on every one', () => {
    const rows = rowsOf({ source: '' });

    expect([...rows.keys()]).toEqual(['admin.modulesVersion']);
  });
});

describe('identityOf', () => {
  it('names a module by what the server holds over what the catalog says', () => {
    const identity = identityOf('tv.kroma.remote', held(), listed());

    expect(identity).toMatchObject({
      name: 'Remote access',
      version: '0.3.32',
      description: 'Held on this server',
    });
  });

  it('reads a module the server does not hold from the catalog', () => {
    const identity = identityOf('tv.kroma.remote', undefined, listed());

    expect(identity).toEqual({
      name: 'Remote access (catalog)',
      version: '0.3.40',
      description: 'Listed in the catalog',
      translations: { fr: { name: 'Accès à distance' } },
    });
  });

  it('takes from the catalog a word the installed manifest leaves out', () => {
    const identity = identityOf('tv.kroma.remote', held({ description: null }), listed());

    expect(identity.description).toBe('Listed in the catalog');
    expect(identity.translations).toEqual({ fr: { name: 'Accès à distance' } });
  });

  it('names a module neither knows by its id, with no description', () => {
    const identity = identityOf('tv.kroma.gone', undefined, undefined);

    expect(identity).toEqual({
      name: 'tv.kroma.gone',
      version: undefined,
      description: '',
      translations: undefined,
    });
  });
});
