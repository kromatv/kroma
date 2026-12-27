import type { StoreCatalog } from '@kromatv/client/modules';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ModuleInfo } from '#admin/features/modules/module-info.component';
import { catalogOf, catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import type { KnownModule } from '#admin/features/modules/module-relations';

const ID = 'tv.kroma.vpn';
const KROMA = 'ed25519-kroma';
const AUTHOR = 'ed25519-author';

const CATALOG = { ...catalogOf([]), kromaKeys: [KROMA] };

function show({ installed, entry }: Partial<KnownModule>, catalog: StoreCatalog | null = CATALOG) {
  render(
    <ConsoleStage>
      <ModuleInfo module={{ id: ID, installed, entry }} about={{}} catalog={catalog} />
    </ConsoleStage>,
  );
}

describe('who signed a module', () => {
  it('is KROMA when the key is one of its own', () => {
    show({ entry: catalogRow(ID, { signer: KROMA }) });

    expect(screen.getByText(`KROMA · ${KROMA}`)).toBeTruthy();
  });

  it('is the key alone when it is that of its author', () => {
    show({ entry: catalogRow(ID, { signer: AUTHOR }) });

    expect(screen.getByText(AUTHOR)).toBeTruthy();
  });

  it('is the key alone while no catalog says which keys are its own', () => {
    show({ entry: catalogRow(ID, { signer: KROMA }) }, null);

    expect(screen.getByText(KROMA)).toBeTruthy();
  });

  it('is said of the installed copy before the one on offer', () => {
    const origin = {
      kind: 'registry',
      installedAt: 0,
      localBuild: false,
      official: true,
      signer: AUTHOR,
    } as const;

    show({ installed: heldModule(ID, { origin }), entry: catalogRow(ID, { signer: KROMA }) });

    expect(screen.getByText(AUTHOR)).toBeTruthy();
    expect(screen.queryByText(`KROMA · ${KROMA}`)).toBeNull();
  });
});
