// @vitest-environment jsdom
import { Text } from '@kromatv/ui/kit';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NavFold } from '#web/shared/ui/nav-fold.component';
import { showInSidebar } from '#web/shared/ui/sidebar-room.fixture';

afterEach(cleanup);

const fold = (
  <NavFold>
    <Text>v0.1.42</Text>
  </NavFold>
);

const trigger = () => screen.queryByRole('button', { name: 'Toggle Sidebar' });

describe('<NavFold>', () => {
  it('keeps what the shell put there beside the trigger', async () => {
    await showInSidebar(fold);

    expect(screen.getByText('v0.1.42')).toBeDefined();
    expect(trigger()).not.toBeNull();
  });

  it('keeps only the trigger while folded', async () => {
    await showInSidebar(fold, { folded: true });

    expect(screen.queryByText('v0.1.42')).toBeNull();
    expect(trigger()).not.toBeNull();
  });

  it('draws no trigger in a phone sheet, which closes on its own button', async () => {
    await showInSidebar(fold, { width: 390, sheet: true });

    expect(screen.getByText('v0.1.42')).toBeDefined();
    expect(trigger()).toBeNull();
  });
});
