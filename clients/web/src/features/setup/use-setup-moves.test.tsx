// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { press, showStep } from './setup-screen.fixture';
import type { SetupStep } from './setup-steps';
import { useSetupMoves } from './use-setup-moves.hook';

const on = { onStep: vi.fn(), onStart: vi.fn(), onLeave: vi.fn() };

function Moves({ step }: Readonly<{ step: SetupStep }>) {
  const { back, next } = useSetupMoves({ step, start: 'fresh', ...on });
  return (
    <>
      <button type="button" onClick={back}>
        Back
      </button>
      <button type="button" onClick={next}>
        Next
      </button>
    </>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

it('stays on the first step when there is none before it', async () => {
  await showStep(<Moves step="language" />);

  await press('Back');

  expect(on.onStep).toHaveBeenCalledExactlyOnceWith('language');
});

it('leaves out the import of an owner who starts fresh', async () => {
  await showStep(<Moves step="owner" />);

  await press('Next');

  expect(on.onStep).toHaveBeenCalledExactlyOnceWith('media');
});
