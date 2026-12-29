import { ModuleId } from '@kromatv/client/modules';
import { recordingClient } from '@kromatv/client/test';
import { addCatalogs } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { act, render, renderHook, screen } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AdminHostProvider, type AdminHostValue } from './admin/context';
import { ModuleScope, ModuleSharedProvider, useModuleApi, useScopedModuleId, useT } from './scope';

const MODULE_ID = 'tv.kroma.probe';

const disposers: (() => void)[] = [];

function install(catalogs: Record<string, Record<string, string>>, scope = MODULE_ID) {
  disposers.push(addCatalogs(scope, catalogs));
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) {
    dispose();
  }
});

function Message({ messageKey }: Readonly<{ messageKey: string }>) {
  const t = useT();
  return <span>{t(messageKey)}</span>;
}

function mount(children: ReactNode, id: string | null = MODULE_ID) {
  render(
    <I18nProvider locale="fr">
      {id === null ? children : <ModuleScope id={id}>{children}</ModuleScope>}
    </I18nProvider>,
  );
}

describe('useT inside a module', () => {
  it('reads a key the module shipped and the app has never heard of', () => {
    install({ fr: { 'probe.own': 'Depuis le module' } });

    mount(<Message messageKey="probe.own" />);

    expect(screen.getByText('Depuis le module')).toBeTruthy();
  });

  it('falls back to the app for a key the module does not carry', () => {
    install({ fr: { 'probe.own': 'Depuis le module' } });

    mount(<Message messageKey="common.cancel" />);

    expect(screen.queryByText('common.cancel')).toBeNull();
  });

  it('lets a module override an app key for itself alone', () => {
    install({ fr: { 'common.cancel': 'Laisser tomber' } });

    mount(<Message messageKey="common.cancel" />);

    expect(screen.getByText('Laisser tomber')).toBeTruthy();
  });

  it('leaves the app untouched outside a module page', () => {
    install({ fr: { 'common.cancel': 'Laisser tomber' } });

    mount(<Message messageKey="common.cancel" />, null);

    expect(screen.queryByText('Laisser tomber')).toBeNull();
  });

  it('does not leak one module catalog into another', () => {
    install({ fr: { 'probe.own': 'Depuis le module' } });

    mount(<Message messageKey="probe.own" />, 'tv.kroma.other');

    expect(screen.getByText('probe.own')).toBeTruthy();
  });
});

function ScopedId() {
  return <span>{useScopedModuleId()}</span>;
}

describe('useScopedModuleId', () => {
  it('names the module the host is rendering', () => {
    mount(<ScopedId />);

    expect(screen.getByText(MODULE_ID)).toBeTruthy();
  });

  it('refuses a page the host did not mount as a module', () => {
    expect(() => mount(<ScopedId />, null)).toThrow(
      'a module hook must be used inside a module page',
    );
  });
});

async function pathAsked(given: Partial<AdminHostValue>): Promise<string | undefined> {
  const { client, calls } = recordingClient(() => ({ json: MODULE_ID }));
  const host: AdminHostValue = { client, user: null, apiBase: 'http://kroma.test', ...given };
  const { result } = renderHook(() => useModuleApi(), {
    wrapper: ({ children }) => (
      <AdminHostProvider value={host}>
        <ModuleScope id={MODULE_ID}>{children}</ModuleScope>
      </AdminHostProvider>
    ),
  });
  await result.current.get('/owner', ModuleId);
  return calls[0]?.path;
}

describe('useModuleApi', () => {
  it("reaches the module's routes at its admin mount in the admin shell", async () => {
    expect(await pathAsked({})).toBe(`/admin/m/${MODULE_ID}/owner`);
  });

  it('reaches them at the account mount where the shell renders the page to any account', async () => {
    expect(await pathAsked({ moduleMount: 'account' })).toBe(`/module/${MODULE_ID}/owner`);
  });
});

let release = () => {};

describe('a module surface under a host that loads its packages on demand', () => {
  it('waits for the shared packages, then renders the module', async () => {
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    render(
      <ModuleSharedProvider ready={() => ready}>
        <Suspense fallback={<span>waiting</span>}>
          <ModuleScope id={MODULE_ID}>
            <span>module page</span>
          </ModuleScope>
        </Suspense>
      </ModuleSharedProvider>,
    );

    expect(screen.getByText('waiting')).toBeTruthy();

    await act(async () => release());

    expect(await screen.findByText('module page')).toBeTruthy();
  });

  it('renders at once when nothing is left to wait for', () => {
    render(
      <ModuleSharedProvider ready={() => null}>
        <Suspense fallback={<span>waiting</span>}>
          <ModuleScope id={MODULE_ID}>
            <span>module page</span>
          </ModuleScope>
        </Suspense>
      </ModuleSharedProvider>,
    );

    expect(screen.getByText('module page')).toBeTruthy();
  });
});
