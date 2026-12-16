// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, type Mock, vi } from 'vitest';
import { RateButton } from './title-rate.component';

const said = vi.hoisted((): { held: Record<string, string>; react: Mock } => ({
  held: {},
  react: vi.fn(),
}));
vi.mock('#web/shared/lib/providers/reactions', () => ({
  useReactions: () => ({
    reactionOf: (id: string) => said.held[id] ?? null,
    react: said.react,
  }),
}));

const inputHost = createInputTestHost();

beforeEach(() => {
  said.held = {};
  said.react.mockReset();
  inputHost.clearPressGuard();
});

afterEach(cleanup);

function rate(localId: string | null) {
  return inputHost.render(
    <I18nProvider locale="en">
      <KitProvider>
        <RateButton kind="movie" localId={localId} />
      </KitProvider>
    </I18nProvider>,
  );
}

function choose(trigger: string, reaction: string) {
  fireEvent.click(screen.getByRole('button', { name: trigger }));
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('button', { name: reaction }));
}

it('loves a title of the library through its Rate button', () => {
  rate('m1');

  choose('Rate', 'Love');

  expect(said.react).toHaveBeenCalledWith('m1', 'love');
});

it('wears the reaction held and offers the three', () => {
  said.held = { m1: 'not-for-me' };
  rate('m1');

  fireEvent.click(screen.getByRole('button', { name: 'Rate: Not for me' }));

  expect(screen.getByRole('button', { name: 'Not for me' }).getAttribute('aria-pressed')).toBe(
    'true',
  );
  expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
});

it('takes a reaction back when it is chosen again', () => {
  said.held = { m1: 'like' };
  rate('m1');

  choose('Rate: Like', 'Like');

  expect(said.react).toHaveBeenCalledWith('m1', null);
});

it('offers nothing for a title the library does not hold', () => {
  const { container } = rate(null);

  expect(container.textContent).toBe('');
  expect(screen.queryByRole('button')).toBeNull();
});
