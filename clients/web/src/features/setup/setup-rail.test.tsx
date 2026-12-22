// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { SetupRail } from './setup-rail.component';
import { press, showScreen } from './setup-screen.fixture';
import type { SetupStart, SetupStep } from './setup-steps';

const onStep = vi.fn();

interface Place {
  step: SetupStep;
  reached?: SetupStep;
  open?: SetupStep[];
  start?: SetupStart;
}

function show({ step, reached = step, open = [step], start = 'fresh' }: Place) {
  return showScreen(
    <SetupRail step={step} reached={reached} open={open} start={start} onStep={onStep} />,
  );
}

const stepNames = () => screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'));

beforeEach(() => {
  onStep.mockReset();
});

it('lists the steps by name, and says which are done', async () => {
  await show({ step: 'owner' });

  expect(screen.getByRole('tablist', { name: 'Setup steps' })).toBeTruthy();
  expect(stepNames()).toEqual([
    'Step 1 of 8: Language, done',
    'Step 2 of 8: Start, done',
    'Step 3 of 8: Your account',
    'Step 4 of 8: Media',
    'Step 5 of 8: Modules',
    'Step 6 of 8: People',
    'Step 7 of 8: Backups',
    'Step 8 of 8: Privacy',
  ]);
});

it('counts the import for an owner who brings a server over', async () => {
  await show({ step: 'owner', start: 'bring' });

  expect(stepNames()).toContain('Step 4 of 9: Import');
});

it('goes to a step the owner has been to, ahead or behind', async () => {
  await show({
    step: 'media',
    reached: 'people',
    open: ['language', 'start', 'owner', 'media', 'modules', 'people'],
  });

  await press(/Language/, 'tab');
  await press(/People/, 'tab');

  expect(onStep.mock.calls).toEqual([['language'], ['people']]);
});

it('does not go to a step the owner has not reached', async () => {
  await show({ step: 'owner', open: ['language', 'start', 'owner'] });

  await press(/Privacy/, 'tab');

  expect(onStep).not.toHaveBeenCalled();
});

it('does not go to a step that is behind and closed', async () => {
  await show({ step: 'media', open: ['media'] });

  await press(/Language/, 'tab');

  expect(onStep).not.toHaveBeenCalled();
});
