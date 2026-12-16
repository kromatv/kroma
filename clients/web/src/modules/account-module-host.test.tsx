// @vitest-environment jsdom
import { ModuleId } from '@kromatv/client/modules';
import { recordingClient } from '@kromatv/client/test';
import { ModuleScope, useModuleApi } from '@kromatv/module-sdk';
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: recorded.client, user: null }),
}));

import { AccountModuleHost } from './account-module-host.component';

const recorded = recordingClient(() => ({ json: 'tv.kroma.lights' }));

it("reaches a module page's routes at the mount any signed-in account reaches", async () => {
  const { result } = renderHook(() => useModuleApi(), {
    wrapper: ({ children }) => (
      <AccountModuleHost>
        <ModuleScope id="tv.kroma.lights">{children}</ModuleScope>
      </AccountModuleHost>
    ),
  });

  await result.current.get('/account', ModuleId);

  expect(recorded.calls.map((call) => call.path)).toEqual(['/module/tv.kroma.lights/account']);
});
