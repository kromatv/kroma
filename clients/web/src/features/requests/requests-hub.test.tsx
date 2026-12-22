// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressWhenShown, showPage } from './requests-stage.fixture';

vi.mock('@kromatv/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/admin')>()),
  UpcomingList: () => <p>what is due</p>,
}));
vi.mock('#web/features/requests/mine/my-requests-list.component', () => ({
  MyRequestsList: () => <p>what was asked</p>,
}));
vi.mock('#web/features/requests/missing/missing-list.component', () => ({
  MissingList: () => <p>what is missing</p>,
}));

const { RequestsHubPage } = await import('./requests-hub.component');

const SHOWN = /^what (is due|was asked|is missing)$/;

afterEach(cleanup);

describe('the requests page', () => {
  it.each([
    { tab: 'mine', shown: 'what was asked' },
    { tab: 'upcoming', shown: 'what is due' },
    { tab: 'missing', shown: 'what is missing' },
  ] as const)('shows one list at a time: $tab', async ({ tab, shown }) => {
    await showPage(<RequestsHubPage tab={tab} onTab={vi.fn()} />);

    expect(screen.getAllByText(SHOWN).map((node) => node.textContent)).toEqual([shown]);
    expect(screen.getByRole('heading', { name: 'My requests' })).toBeTruthy();
  });

  it('hands back the tab picked', async () => {
    const onTab = vi.fn();
    await showPage(<RequestsHubPage tab="mine" onTab={onTab} />);

    await pressWhenShown('Upcoming', 'radio');

    expect(onTab).toHaveBeenCalledWith('upcoming');
  });
});
