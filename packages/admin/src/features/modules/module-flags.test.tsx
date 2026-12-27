import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { describe, expect, it } from 'vitest';
import { Flags } from '#admin/features/modules/module-flags';
import { heldModule } from '#admin/features/modules/module-store.fixture';
import type { AdminModule, ModuleOrigin } from '#admin/shared/module-api/module-api';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';

const inputHost = createInputTestHost();
const ORIGIN: ModuleOrigin = {
  kind: 'registry',
  installedAt: 0,
  localBuild: false,
  official: true,
};

function flagsOf(over: Partial<AdminModule>): string | null {
  const module = heldModule('tv.kroma.vpn', { permissions: {}, origin: ORIGIN, ...over });
  const { container } = inputHost.render(
    <KitProvider>
      <ConsoleStage>
        <Flags m={module} update={undefined} withdrawn={false} />
      </ConsoleStage>
    </KitProvider>,
  );
  return container.textContent;
}

describe('what sets an installed module apart', () => {
  it('says nothing of one with nothing special about it', () => {
    expect(flagsOf({})).toBe('');
    expect(flagsOf({ origin: undefined })).toBe('');
  });

  it('tells a kept version and a local build apart', () => {
    expect(flagsOf({ origin: { ...ORIGIN, held: true } })).toBe('Version kept');
    expect(flagsOf({ origin: { ...ORIGIN, localBuild: true } })).toBe('Local build');
  });

  it('marks a module that misses another one only while it is on', () => {
    expect(flagsOf({ enabled: true, unmet: ['tv.kroma.remote'] })).toBe('Inert');
    expect(flagsOf({ enabled: false, unmet: ['tv.kroma.remote'] })).toBe('');
  });
});
