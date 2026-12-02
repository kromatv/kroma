// @vitest-environment jsdom
import { RequestId } from '@kromatv/client/requests';
import { onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { lazy, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AdminHostProvider } from './admin/context';
import { defineModule } from './define';
import { ModuleRegistry } from './registry';
import { useModuleApi, useScopedModuleId } from './scope';
import { ModuleSlot, ModuleSlotProvider } from './slot';
import { moduleHost } from './testing';

const MANIFEST = { id: 'tv.kroma.acq', version: '1.0.0' };

const REQUEST = RequestId.parse('r1');

function mod(id: string, label: string, dependencies?: Record<string, string>) {
  return defineModule(
    { ...MANIFEST, id, dependencies },
    {
      slots: {
        'requests.detail': ({ title }: { title: string }) => <span>{`${label}:${title}`}</span>,
      },
    },
  );
}

function OwnId() {
  const api = useModuleApi() as unknown as { id: string };
  return <span>{api.id}</span>;
}

type Listed = { id: string; enabled?: boolean; places?: Record<string, unknown> }[];

function hostOf(registry: ModuleRegistry, enabled: Listed) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The enabled flags come from `GET /api/modules`, which the slot reads through
  // the shared ['modules'] query; seeding it keeps the test off the network.
  queryClient.setQueryData(['modules'], enabled);
  const client = {
    modules: { list: () => Promise.resolve(enabled), api: (id: string) => ({ id }) },
  } as never;
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AdminHostProvider value={{ client, user: null, apiBase: '' }}>
        <ModuleSlotProvider registry={registry}>{children}</ModuleSlotProvider>
      </AdminHostProvider>
    </QueryClientProvider>
  );
}

function show(registry: ModuleRegistry, enabled: Listed) {
  render(
    onScreen(
      <ModuleSlot
        name="requests.detail"
        requestId={REQUEST}
        kind="show"
        title="Alien"
        canGrab
        placeholder={<span>on its way</span>}
      />,
    ),
    { wrapper: hostOf(registry, enabled) },
  );
}

function throwing(id: string, answer: { error: Error | null }) {
  function Part() {
    if (answer.error) {
      throw answer.error;
    }
    return <span>{`${id} drawn`}</span>;
  }
  return defineModule({ ...MANIFEST, id }, { slots: { 'requests.detail': Part } });
}

function loading(id: string) {
  const Part = lazy(() => new Promise<{ default: () => ReactNode }>(() => undefined));
  return defineModule({ ...MANIFEST, id }, { slots: { 'requests.detail': Part } });
}

function mount(registry: ModuleRegistry, enabled: Listed) {
  const wrapper = hostOf(registry, enabled);
  return render(
    <ModuleSlot
      name="requests.detail"
      requestId={REQUEST}
      kind="show"
      title="Alien"
      canGrab
      fallback={<span>nothing</span>}
    />,
    { wrapper },
  );
}

describe('ModuleSlot', () => {
  it('fills the slot from a module that registers after the slot first rendered', () => {
    const registry = new ModuleRegistry();
    mount(registry, [{ id: 'tv.kroma.acq', enabled: true }]);

    act(() => {
      registry.register(mod('tv.kroma.acq', 'acq'));
    });

    expect(screen.getByText('acq:Alien')).toBeTruthy();
    expect(screen.queryByText('nothing')).toBeNull();
  });

  it('falls back again once the module that filled it unregisters', () => {
    const registry = new ModuleRegistry().register(mod('tv.kroma.acq', 'acq'));
    mount(registry, [{ id: 'tv.kroma.acq', enabled: true }]);

    act(() => {
      registry.unregister('tv.kroma.acq');
    });

    expect(screen.getByText('nothing')).toBeTruthy();
  });

  it('renders what an enabled module contributes, with the page-supplied props', () => {
    const registry = new ModuleRegistry().register(mod('tv.kroma.acq', 'acq'));
    mount(registry, [{ id: 'tv.kroma.acq', enabled: true }]);
    expect(screen.getByText('acq:Alien')).toBeTruthy();
  });

  it('draws the modules the admin ordered first, less one they hid there', () => {
    const registry = new ModuleRegistry()
      .register(mod('tv.kroma.a', 'a'))
      .register(mod('tv.kroma.b', 'b'))
      .register(mod('tv.kroma.c', 'c'));
    mount(registry, [
      { id: 'tv.kroma.a', places: { 'requests.detail': { hidden: true } } },
      { id: 'tv.kroma.c', places: { 'requests.detail': { rank: 0 } } },
    ]);

    expect(screen.getAllByText(/:Alien$/).map((node) => node.textContent)).toEqual([
      'c:Alien',
      'b:Alien',
    ]);
  });

  it('mounts each contribution inside its own module scope', () => {
    const registry = new ModuleRegistry().register(
      defineModule(MANIFEST, { slots: { 'requests.detail': OwnId } }),
    );

    mount(registry, [{ id: 'tv.kroma.acq', enabled: true }]);

    expect(screen.getByText('tv.kroma.acq')).toBeTruthy();
  });

  it('falls back when nothing is registered for the slot', () => {
    mount(new ModuleRegistry(), []);
    expect(screen.getByText('nothing')).toBeTruthy();
  });

  it('falls back when the only contributor is disabled', () => {
    const registry = new ModuleRegistry().register(mod('tv.kroma.acq', 'acq'));
    mount(registry, [{ id: 'tv.kroma.acq', enabled: false }]);
    expect(screen.getByText('nothing')).toBeTruthy();
    expect(screen.queryByText('acq:Alien')).toBeNull();
  });

  it('renders several contributors in dependency order', () => {
    const registry = new ModuleRegistry()
      .register(mod('tv.kroma.b', 'b', { 'tv.kroma.a': '*' }))
      .register(mod('tv.kroma.a', 'a'));
    const { container } = mount(registry, [
      { id: 'tv.kroma.a', enabled: true },
      { id: 'tv.kroma.b', enabled: true },
    ]);
    expect(container.textContent).toBe('a:Alienb:Alien');
  });

  it('fills the slot from a module built before the map, which lists its slots', () => {
    const listed = defineModule(MANIFEST, {
      slots: [
        { slot: 'library.upgrades' as const, component: () => <span>upgrades</span> },
        { slot: 'requests.detail' as const, component: () => <span>listed</span> },
      ],
    });

    mount(new ModuleRegistry().register(listed), [{ id: 'tv.kroma.acq', enabled: true }]);

    expect(screen.getByText('listed')).toBeTruthy();
    expect(screen.queryByText('upgrades')).toBeNull();
  });

  it('renders the fallback with no provider at all, rather than throwing', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['modules'], []);
    const client = { modules: { list: () => Promise.resolve([]) } } as never;
    render(
      <QueryClientProvider client={queryClient}>
        <AdminHostProvider value={{ client, user: null, apiBase: '' }}>
          <ModuleSlot
            name="requests.detail"
            requestId={REQUEST}
            kind="movie"
            title="Heat"
            canGrab={false}
            fallback={<span>nothing</span>}
          />
        </AdminHostProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByText('nothing')).toBeTruthy();
  });

  it('keeps the other modules of the slot drawn when one of them throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const registry = new ModuleRegistry()
      .register(mod('tv.kroma.a', 'a'))
      .register(throwing('tv.kroma.b', { error: new Error('boom') }));

    show(registry, [{ id: 'tv.kroma.a' }, { id: 'tv.kroma.b' }]);

    expect(screen.getByText('a:Alien')).toBeTruthy();
    expect(screen.getByText('This part could not be shown')).toBeTruthy();
  });

  it('draws a module that threw again once its retry is pressed', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer: { error: Error | null } = { error: new Error('boom') };
    show(new ModuleRegistry().register(throwing('tv.kroma.b', answer)), [{ id: 'tv.kroma.b' }]);
    answer.error = null;

    act(() => screen.getByText('Try again').click());

    expect(screen.getByText('tv.kroma.b drawn')).toBeTruthy();
  });

  it('draws the modules that are ready while the code of another is on its way', () => {
    const registry = new ModuleRegistry()
      .register(mod('tv.kroma.a', 'a'))
      .register(loading('tv.kroma.slow'));

    show(registry, [{ id: 'tv.kroma.a' }, { id: 'tv.kroma.slow' }]);

    expect(screen.getByText('a:Alien')).toBeTruthy();
    expect(screen.getByText('on its way')).toBeTruthy();
  });
});

function ClientSettings({ clientId }: Readonly<{ clientId: string }>) {
  return <span>{`${useScopedModuleId()}:${clientId}`}</span>;
}

function filler(id: string, dependencies?: Record<string, string>) {
  return defineModule(
    { ...MANIFEST, id, dependencies },
    { slots: { 'tv.kroma.test/client.settings': ClientSettings } },
  );
}

function openSettings(registry: ModuleRegistry) {
  return render(
    <ModuleSlotProvider registry={registry}>
      <ModuleSlot
        name="tv.kroma.test/client.settings"
        clientId="c1"
        readOnly={false}
        fallback={<span>no module fills it</span>}
      />
    </ModuleSlotProvider>,
    { wrapper: moduleHost().wrapper },
  );
}

describe('ModuleSlot, for a slot a module opens in its own page', () => {
  it('draws each module that fills it in its own scope, in dependency order, with the page props', () => {
    const registry = new ModuleRegistry()
      .register(filler('tv.acme.extra', { 'tv.acme.qbit': '*' }))
      .register(filler('tv.acme.qbit'));

    const { container } = openSettings(registry);

    expect(container.textContent).toBe('tv.acme.qbit:c1tv.acme.extra:c1');
  });

  it('falls back when the modules registered fill only core slots', () => {
    const registry = new ModuleRegistry().register(mod('tv.acme.qbit', 'qbit'));

    openSettings(registry);

    expect(screen.getByText('no module fills it')).toBeTruthy();
  });
});
