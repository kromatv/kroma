// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandMenu } from './command-menu.component';

const mocks = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('#web/features/catalog/commands/use-catalog-commands.hook', () => ({
  useCatalogCommands: () => mocks.calls.push('catalog'),
}));
vi.mock('#web/features/accounts/use-account-commands.hook', () => ({
  useAccountCommands: () => mocks.calls.push('account'),
}));
vi.mock('#web/features/accounts/use-preference-commands.hook', () => ({
  usePreferenceCommands: () => mocks.calls.push('preferences'),
}));
vi.mock('#web/features/admin/use-admin-commands.hook', () => ({
  useAdminCommands: () => mocks.calls.push('admin'),
}));
vi.mock('#web/features/catalog/commands/use-library-search-commands.hook', () => ({
  useLibrarySearchCommands: () => mocks.calls.push('search'),
}));
vi.mock('#web/shared/ui/commands/command-palette.component', () => ({
  CommandPalette: () => null,
}));

afterEach(cleanup);

describe('CommandMenu', () => {
  it('lists the catalogue, the account, its preferences and the console, with search last so ties stay below', () => {
    mocks.calls = [];

    render(<CommandMenu />);

    expect(mocks.calls).toEqual(['catalog', 'account', 'preferences', 'admin', 'search']);
  });
});
