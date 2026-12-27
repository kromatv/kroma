import { ModuleId, StorePlan, StorePlanModule } from '@kromatv/client/modules';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import {
  dataText,
  dialogTitle,
  requestOf,
  runLabel,
} from '#admin/features/modules/module-install-words';

const VPN = ModuleId.parse('tv.kroma.vpn');
const t = createTranslator('en');

function planOf(over: Partial<StorePlanModule>): StorePlan {
  const vpn = StorePlanModule.parse({
    id: VPN,
    name: 'VPN',
    version: '0.9.0',
    requested: true,
    ...over,
  });
  return StorePlan.parse({
    requested: VPN,
    modules: [vpn],
    optional: [],
    missing: [],
    totalSize: 0,
  });
}

const FIRST = requestOf(planOf({}), { id: VPN });
const UPDATE = requestOf(planOf({ installedVersion: '0.8.0' }), { id: VPN });
const CHOSEN = requestOf(planOf({ installedVersion: '0.8.0' }), { id: VPN, version: '0.9.0' });
const BACK = requestOf(planOf({ installedVersion: '1.0.0', goesBack: true }), {
  id: VPN,
  version: '0.9.0',
});

describe('the words of an install', () => {
  it('names the module by its id until its plan is there', () => {
    expect(dialogTitle('plan', requestOf(null, { id: VPN }), t)).toBe('Install tv.kroma.vpn');
  });

  it('tells a first install, an update, a picked version and a way back apart', () => {
    const titles = [FIRST, UPDATE, CHOSEN, BACK].map((what) => dialogTitle('running', what, t));
    const buttons = [FIRST, UPDATE, CHOSEN, BACK].map((what) => runLabel(what, t));

    expect(titles).toEqual([
      'Install VPN',
      'Update VPN',
      'Install VPN 0.9.0',
      'Go back to VPN 0.9.0',
    ]);
    expect(buttons).toEqual(['Install', 'Update', 'Install', 'Go back to this version']);
  });

  it('says how it ended, or that the data is in question, whatever was asked', () => {
    expect(dialogTitle('data', BACK, t)).toBe("This version can't read the current data");
    expect(dialogTitle('done', BACK, t)).toBe('Installed');
    expect(dialogTitle('error', BACK, t)).toBe('Install failed');
  });

  it('dates the copy the data goes back to, or says there is none', () => {
    const copied = { copiedAt: Date.UTC(2026, 11, 20, 9) / 1000, locale: 'en' };

    expect(dataText(BACK, copied, t)).toContain('the copy of December 20, 2026');
    expect(dataText(BACK, { ...copied, copiedAt: null }, t)).toContain('there is no earlier copy');
  });
});
