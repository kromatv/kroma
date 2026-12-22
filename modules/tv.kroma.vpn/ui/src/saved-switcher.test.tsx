// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SavedSwitcher } from './saved-switcher.component';
import { open, options, pick, select } from './stage.fixture';
import { saved } from './vpn.fixture';

const KEPT = [saved('home', { active: true }), saved('a/b')];
const onSwitched = vi.fn();

const switcher = (kept = KEPT, answers: Answers = {}) =>
  open(<SavedSwitcher saved={kept} onSwitched={onSwitched} />, answers);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('switching between kept configs', () => {
  it('shows nothing until there are two to choose between', async () => {
    await switcher([saved('home', { active: true })]);

    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('lists them with the one in use picked', async () => {
    await switcher();

    expect(select('vpn.savedSwitch').textContent).toContain('home');
    expect(await options('vpn.savedSwitch')).toEqual(['home', 'a/b']);
  });

  it('asks to pick one when none is in use', async () => {
    await switcher([saved('home'), saved('work')]);

    expect(select('vpn.savedSwitch').textContent).toContain('vpn.savedSwitch');
  });

  it('moves the tunnel to the one picked', async () => {
    const host = await switcher(KEPT, { 'POST /vpn/saved/a%2Fb/use': { saved: [] } });

    await pick('vpn.savedSwitch', 'a/b');

    expect(host.requests).toEqual([{ route: 'POST /vpn/saved/a%2Fb/use', body: {} }]);
    expect(onSwitched).toHaveBeenCalledOnce();
  });

  it('asks nothing when the one in use is picked again', async () => {
    const host = await switcher();

    await pick('vpn.savedSwitch', 'home');

    expect(host.requests).toEqual([]);
  });

  it('shows what the server said when it cannot switch', async () => {
    await switcher(KEPT, { 'POST /vpn/saved/a%2Fb/use': new Error('the tunnel is busy') });

    await pick('vpn.savedSwitch', 'a/b');

    expect(screen.getByText('the tunnel is busy')).toBeTruthy();
    expect(onSwitched).not.toHaveBeenCalled();
  });

  it('says the switch failed when the server says nothing', async () => {
    await switcher();

    await pick('vpn.savedSwitch', 'a/b');

    expect(screen.getByText('requests.actionFailed')).toBeTruthy();
  });
});
