import { ModuleId } from '@kromatv/client/modules';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FeaturesList } from '#admin/features/modules/module-features.component';
import type { ActiveModule } from '#admin/features/modules/module-ops';
import { knownModules } from '#admin/features/modules/module-relations';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';
import { ConsoleStage, measureEveryBox } from '#admin/shared/platform/console.fixture';

const VPN = heldModule('tv.x.vpn', { name: 'Tunnel', contributes: [{ point: 'network' }] });
const GRAB = heldModule('tv.x.grab', {
  name: 'Grab',
  enabled: false,
  consumes: [{ point: 'network' }, { point: 'tv.x.board/pin' }],
});
const PLEX = catalogRow('tv.x.plex', { name: 'Plex', contributes: [{ point: 'importer' }] });

const onOpen = vi.fn();
const onInstall = vi.fn();

function show(modules = [VPN, GRAB], active = new Map<string, ActiveModule>()) {
  const known = knownModules(modules, modules.length > 0 ? [PLEX] : []);
  render(
    <ConsoleStage>
      <FeaturesList
        modules={modules}
        known={known}
        active={active}
        onOpen={onOpen}
        onInstall={onInstall}
      />
    </ConsoleStage>,
  );
  measureEveryBox(document);
}

it('says what KROMA does now and with which module, then what can be added', () => {
  show();

  expect(screen.getByText('Send downloads through a VPN')).toBeTruthy();
  expect(screen.getByText('Move from another server')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Tunnel' }));
  fireEvent.click(screen.getByRole('button', { name: 'Install' }));

  expect(onOpen).toHaveBeenCalledWith('tv.x.vpn');
  expect(onInstall).toHaveBeenCalledWith('tv.x.plex');
});

it('shows how far the install of a module came in place of its button', () => {
  const id = ModuleId.parse('tv.x.plex');

  show([VPN], new Map([[id, { id, op: 'op-1', phase: 'download', received: 1, total: 4 }]]));

  expect(screen.getByText('25%')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Install' })).toBeNull();
});

it('says which modules work together', () => {
  show();

  expect(screen.getByRole('heading', { name: 'Modules that work together' })).toBeTruthy();
  expect(screen.getByText('Works with Tunnel')).toBeTruthy();
});

it('keeps the extension points folded for who writes a module', () => {
  show();
  expect(screen.queryByText('tv.x.board/pin')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: /extension points/ }));

  expect(screen.getByText('tv.x.board/pin')).toBeTruthy();
  expect(screen.getByText('Unanswered')).toBeTruthy();
  expect(screen.getByText('Called by: KROMA, Grab')).toBeTruthy();
});

it('says so when no module adds anything', () => {
  show([]);

  expect(screen.getByText('No module adds a feature yet')).toBeTruthy();
});
