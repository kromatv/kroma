// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouterTunnels } from './router-tunnels.component';
import type { SavedConfig } from './schemas';
import { open, pressOn } from './stage.fixture';
import { PROTON, saved } from './vpn.fixture';

const HOME = saved('home', { active: true });
const onChanged = vi.fn();

const tunnels = (kept: SavedConfig[], answers: Answers = {}, slots = 4) =>
  open(<RouterTunnels saved={kept} slots={slots} onChanged={onChanged} />, answers);

const choice = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^${name}`) });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the tunnels a network rule can pick', () => {
  it('shows nothing while the default is the only kept config', async () => {
    await tunnels([HOME]);

    expect(screen.queryByText('vpn.routerTitle')).toBeNull();
  });

  it('ticks the ones that run and names the default', async () => {
    await tunnels([HOME, saved('work', { routable: true }), saved('lab')]);

    expect(choice('work').getAttribute('aria-checked')).toBe('true');
    expect(choice('lab').getAttribute('aria-checked')).toBe('false');
    expect(choice('home').textContent).toContain('vpn.routerDefault');
    expect(choice('lab').textContent).not.toContain('vpn.routerDefault');
  });

  it('gives a kept config its own tunnel', async () => {
    const host = await tunnels([HOME, saved('a/b')], {
      'PUT /vpn/saved/a%2Fb/network': { saved: [] },
    });

    await pressOn(choice('a/b'));

    expect(host.requests).toEqual([{ route: 'PUT /vpn/saved/a%2Fb/network', body: { on: true } }]);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it('takes a tunnel back', async () => {
    const host = await tunnels([HOME, saved('work', { routable: true })], {
      'PUT /vpn/saved/work/network': { saved: [] },
    });

    await pressOn(choice('work'));

    expect(host.requests.at(-1)?.body).toEqual({ on: false });
  });

  it('holds the others once every slot is taken', async () => {
    await tunnels([HOME, saved('work', { routable: true }), saved('lab')], {}, 1);

    expect(screen.getByText('vpn.routerFull {"count":1}')).toBeTruthy();
    expect(choice('lab').getAttribute('aria-disabled')).toBe('true');
    expect(choice('work').getAttribute('aria-disabled')).not.toBe('true');
  });

  it('warns about the Proton limit only when a Proton config is kept', async () => {
    await tunnels([HOME, saved('work')]);
    const before = screen.queryByText('vpn.routerProtonLimit');
    cleanup();

    await tunnels([HOME, saved('work', { provider: PROTON })]);

    expect(before).toBeNull();
    expect(screen.getByText('vpn.routerProtonLimit')).toBeTruthy();
  });

  it('shows what the server said when it refuses', async () => {
    await tunnels([HOME, saved('work')], {
      'PUT /vpn/saved/work/network': new Error('the router is full'),
    });

    await pressOn(choice('work'));

    expect(screen.getByText('the router is full')).toBeTruthy();
    expect(onChanged).not.toHaveBeenCalled();
  });
});
