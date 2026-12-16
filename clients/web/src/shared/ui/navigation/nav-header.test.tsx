// @vitest-environment jsdom
import { Text } from '@kromatv/ui/kit';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetCommands, listedCommands } from '#web/shared/lib/commands/command-menu.fixture';
import { NavActionsProvider } from '#web/shared/ui/navigation/nav-actions';
import { NavHeader } from '#web/shared/ui/navigation/nav-header.component';
import { showInSidebar } from '#web/shared/ui/navigation/sidebar-room.fixture';

vi.mock('#web/shared/lib/commands/command-menu', async () => ({
  useCommands: (await import('#web/shared/lib/commands/command-menu.fixture')).useFakeCommands,
}));

afterEach(() => {
  cleanup();
  forgetCommands();
});

const foldRows = () => listedCommands().filter((row) => row.label === 'Toggle Sidebar');

function Header() {
  return (
    <NavActionsProvider actions={<Text>Bell</Text>}>
      <NavHeader brand={<Text>KROMA</Text>} mark={<Text>K</Text>} />
    </NavActionsProvider>
  );
}

describe('<NavHeader>', () => {
  it('carries the brand and the controls beside it', async () => {
    await showInSidebar(<Header />);

    expect(screen.getByText('KROMA')).toBeDefined();
    expect(screen.getByText('Bell')).toBeDefined();
    expect(screen.queryByText('K')).toBeNull();
  });

  it('gives way to the mark while folded, the controls still under it', async () => {
    await showInSidebar(<Header />, { folded: true });

    expect(screen.getByText('K')).toBeDefined();
    expect(screen.getByText('Bell')).toBeDefined();
    expect(screen.queryByText('KROMA')).toBeNull();
  });

  it('leaves the controls to the top bar in a phone sheet', async () => {
    await showInSidebar(<Header />, { width: 390, sheet: true });

    expect(screen.getByText('KROMA')).toBeDefined();
    expect(screen.queryByText('Bell')).toBeNull();
  });

  it('folds and opens the column from the command menu', async () => {
    await showInSidebar(<Header />);

    const [row, ...more] = foldRows();
    row?.run?.();

    expect(more).toHaveLength(0);
    expect(await screen.findByText('K')).toBeDefined();
  });

  it('lists nothing to fold in a phone sheet, whose top bar opens it', async () => {
    await showInSidebar(<Header />, { width: 390, sheet: true });

    expect(foldRows()).toHaveLength(0);
  });
});
