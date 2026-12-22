// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { showScreen } from './setup-screen.fixture';
import { SetupStage } from './setup-stage.component';
import type { SetupStep } from './setup-steps';

it.each<{ step: SetupStep; line: string }>([
  { step: 'owner', line: 'One account each, with its own Continue Watching.' },
  { step: 'privacy', line: 'No name, no address, no title.' },
])('says what the $step step is for', async ({ step, line }) => {
  await showScreen(<SetupStage step={step} />);

  expect(screen.getByText('Setting up KROMA')).toBeTruthy();
  expect(screen.getByText(line)).toBeTruthy();
});
