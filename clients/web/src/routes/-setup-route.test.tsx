// @vitest-environment jsdom
import { ImportStep } from '@kromatv/admin';
import { act, cleanup } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Setup } from '#web/features/setup/setup.component';
import { visitRoute } from './-route-stage.fixture';
import { Route } from './setup';

type SetupProps = ComponentProps<typeof Setup>;

const shown = vi.fn<(props: SetupProps) => void>();

vi.mock('#web/features/setup/setup.component', () => ({
  Setup: (props: SetupProps) => {
    shown(props);
    return null;
  },
}));
vi.mock('#web/modules/module-host-provider.component', () => ({
  useRefreshModules: () => () => Promise.resolve(),
}));

async function open(at = '/setup') {
  const router = await visitRoute(Route, { path: '/setup', at });
  const props = shown.mock.lastCall?.[0];
  if (!props) {
    throw new Error('the setup route drew no setup');
  }
  return { router, props };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  shown.mockReset();
});

describe('what the address says of the setup', () => {
  it('starts at the first step of a fresh server', async () => {
    const { props } = await open();

    expect(props).toMatchObject({ step: 'language', start: 'fresh', reached: 'language' });
    expect(props.importStep).toBe(ImportStep);
  });

  it('keeps the furthest step reached when the owner went back', async () => {
    const { props } = await open('/setup?step=owner&start=bring&reached=people');

    expect(props).toMatchObject({ step: 'owner', start: 'bring', reached: 'people' });
  });

  it('counts the step the address names as reached', async () => {
    const { props } = await open('/setup?step=people&reached=owner');

    expect(props.reached).toBe('people');
  });
});

describe('moving through the setup', () => {
  it('writes the step in the address, and how far the owner has been', async () => {
    const { router, props } = await open('/setup?step=media&start=bring&reached=media');

    await act(async () => props.onStep('people'));

    expect(router.state.location.search).toEqual({
      step: 'people',
      start: 'bring',
      reached: 'people',
    });
    expect(router.history.canGoBack()).toBe(true);
  });

  it('keeps how far the owner has been when a step back is opened', async () => {
    const { router, props } = await open('/setup?step=people&reached=people');

    await act(async () => props.onStep('media'));

    expect(router.state.location.search).toMatchObject({ step: 'media', reached: 'people' });
  });

  it('changes how the setup starts without adding a page to go back to', async () => {
    const { router, props } = await open('/setup?step=start&reached=people');

    await act(async () => props.onStart('bring'));

    expect(router.state.location.search).toEqual({
      step: 'start',
      start: 'bring',
      reached: 'people',
    });
    expect(router.history).toHaveLength(1);
  });

  it('leaves for the home', async () => {
    const { router, props } = await open('/setup?step=done');

    await act(async () => props.onLeave());

    expect(router.state.location.pathname).toBe('/');
  });
});
