// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { NotInterestedButton } from '#tv/features/catalog/detail/parts.component';

const refusals = vi.hoisted((): { held: string[]; toggle: Mock } => ({
  held: [],
  toggle: vi.fn(),
}));

vi.mock('#tv/app/providers/not-interested.component', () => ({
  useNotInterested: () => ({
    has: (id: string) => refusals.held.includes(id),
    toggle: refusals.toggle,
  }),
}));

const inputHost = createInputTestHost();
const DUNE = ItemId.parse('m1');

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  refusals.held = [];
  refusals.toggle.mockReset();
});

describe('NotInterestedButton', () => {
  it('turns the title down when pressed', () => {
    inputHost.render(onScreen(<NotInterestedButton id={DUNE} />));

    fireEvent.click(screen.getByRole('button', { name: 'Not interested' }));

    expect(refusals.toggle).toHaveBeenCalledWith(DUNE);
  });

  it('offers to recommend a title turned down again, and says it is pressed', () => {
    refusals.held = ['m1'];

    inputHost.render(onScreen(<NotInterestedButton id={DUNE} />));

    const button = screen.getByRole('button', { name: 'Recommend it again' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });
});
