// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { type DialogProps, dialogOnDemand } from './dialog-on-demand';

function Question({ call, text }: DialogProps<{ text: string }, 'yes'>) {
  return (
    <button type="button" onClick={() => call.end('yes')}>
      {text}
    </button>
  );
}

afterEach(cleanup);

it('fetches the dialog when it is first opened, and once', async () => {
  const load = vi.fn(async () => Question);
  const Ask = dialogOnDemand<{ text: string }, 'yes'>(load);
  render(<Ask />);
  expect(load).not.toHaveBeenCalled();

  act(() => {
    void Ask.call({ text: 'Delete it?' });
    void Ask.call({ text: 'Really?' });
  });

  expect(await screen.findByText('Delete it?')).toBeTruthy();
  expect(await screen.findByText('Really?')).toBeTruthy();
  expect(load).toHaveBeenCalledOnce();
});

it('answers the caller with what the dialog ended on', async () => {
  const Ask = dialogOnDemand<{ text: string }, 'yes'>(async () => Question);
  render(<Ask />);
  let answer = Promise.resolve('');
  act(() => {
    answer = Ask.call({ text: 'Delete it?' });
  });

  const yes = await screen.findByText('Delete it?');
  act(() => yes.click());

  expect(await answer).toBe('yes');
});
