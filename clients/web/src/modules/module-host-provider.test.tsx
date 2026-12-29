import { Text } from '@kromatv/ui/kit';
import { onScreen } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const H = vi.hoisted(() => ({
  list: vi.fn(() => new Promise<never>(() => {})),
}));

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, client: { modules: { list: H.list } } }),
}));
vi.mock('#web/shared/lib/providers/web-runtime', () => ({
  useWebRuntime: () => ({
    client: { modules: { list: H.list } },
    kept: { restored: Promise.resolve(false) },
  }),
}));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

import { ModuleHostProvider, useModuleNavAll } from './module-host-provider.component';

function ModuleLinks() {
  return <Text>{`${useModuleNavAll().length} module links`}</Text>;
}

it('paints a core page while the module list has not answered', async () => {
  render(
    onScreen(
      <QueryClientProvider client={new QueryClient()}>
        <ModuleHostProvider>
          <Text>the home page</Text>
          <ModuleLinks />
        </ModuleHostProvider>
      </QueryClientProvider>,
    ),
  );

  expect(screen.getByText('the home page')).toBeTruthy();
  expect(screen.getByText('0 module links')).toBeTruthy();
  await vi.waitFor(() => expect(H.list).toHaveBeenCalled());
});
