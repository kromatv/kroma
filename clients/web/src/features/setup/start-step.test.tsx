// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { press, showStep } from './setup-screen.fixture';
import type { SetupStart } from './setup-steps';
import { StartStep } from './start-step.component';

const FRESH = 'Start fresh';
const BRING = 'Bring my Plex or Jellyfin server';

const moves = { onStart: vi.fn(), onBack: vi.fn(), onContinue: vi.fn() };

const show = (start: SetupStart) => showStep(<StartStep start={start} {...moves} />);
const chosen = (name: string) => screen.getByRole('radio', { name }).getAttribute('aria-checked');

beforeEach(() => {
  vi.clearAllMocks();
});

it('asks how to start, on the start the setup already has', async () => {
  await show('bring');

  expect(screen.getByRole('heading', { name: 'How do you want to start?' })).toBeTruthy();
  expect(
    screen.getByText('This only decides the next screens. You can add either one later.'),
  ).toBeTruthy();
  expect(chosen(BRING)).toBe('true');
  expect(chosen(FRESH)).toBe('false');
});

it.each<{ from: SetupStart; name: string; to: SetupStart }>([
  { from: 'fresh', name: BRING, to: 'bring' },
  { from: 'bring', name: FRESH, to: 'fresh' },
])('starts with "$name" once it is chosen, and stays on the step', async ({ from, name, to }) => {
  await show(from);

  await press(name, 'radio');

  expect(moves.onStart).toHaveBeenCalledExactlyOnceWith(to);
  expect(moves.onContinue).not.toHaveBeenCalled();
});

it('goes on and back', async () => {
  await show('fresh');

  await press('Continue');
  await press('Back');

  expect(moves.onContinue).toHaveBeenCalledTimes(1);
  expect(moves.onBack).toHaveBeenCalledTimes(1);
});
