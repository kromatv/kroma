import { AdminHostProvider } from '@kromatv/module-sdk';
import { I18nProvider } from '@kromatv/ui';
import { GuidedFlow, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import { type ReactNode, useLayoutEffect, useMemo } from 'react';
import { useWebRuntime } from '#web/shared/lib/web-runtime';
import { type ImportChoices, ImportSession, useImportSession } from './import-session.component';

const inputHost = createInputTestHost();
const SETTLE_MS = 30;
const NOTHING: Partial<ImportChoices> = {};
const TYPED = { entry: { physicalKeyboard: true } };

function Seeded({
  seed,
  children,
}: Readonly<{ seed: Partial<ImportChoices>; children: ReactNode }>) {
  const { update } = useImportSession();
  useLayoutEffect(() => update(seed), [seed, update]);
  return children;
}

function RuntimeHost({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useWebRuntime();
  const host = useMemo(() => ({ client, user: null, apiBase: 'http://kroma.test' }), [client]);
  return <AdminHostProvider value={host}>{children}</AdminHostProvider>;
}

function SessionProbe() {
  const { session } = useImportSession();
  return <span data-testid="session">{JSON.stringify(session)}</span>;
}

/** Draws an import screen the way the setup and the console do: inside a
 * session seeded with `seed`, a guided frame, a query cache, English and the
 * host the shared admin parts reach the server through. */
export function showImport(ui: ReactNode, seed: Partial<ImportChoices> = NOTHING) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  inputHost.render(
    <QueryClientProvider client={client}>
      <KitProvider config={TYPED}>
        <I18nProvider locale="en">
          <RuntimeHost>
            <ImportSession>
              <Seeded seed={seed}>
                <GuidedFlow.Root label="Import">{ui}</GuidedFlow.Root>
                <SessionProbe />
              </Seeded>
            </ImportSession>
          </RuntimeHost>
        </I18nProvider>
      </KitProvider>
    </QueryClientProvider>,
  );
}

/** The session as the screen left it. */
export function sessionNow(): ImportChoices {
  return JSON.parse(screen.getByTestId('session').textContent ?? '{}');
}

/** Lets the queries answer and the screen draw what they said. */
export async function settle() {
  await act(async () => {
    await new Promise((done) => setTimeout(done, SETTLE_MS));
  });
}

/** Presses the control a screen reader names `name`. */
export async function press(name: string) {
  act(() => {
    screen.getByLabelText(name).click();
  });
  await settle();
}
