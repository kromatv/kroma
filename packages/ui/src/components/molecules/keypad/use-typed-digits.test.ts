// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useTypedDigits } from './use-typed-digits.hook';

const bridge = vi.hoisted(() => ({ send: (_key: string) => {} }));

vi.mock('#ui/lib/focus/focus-remote.hook', () => ({
  useHardwareKeys: (handle: (key: string) => void) => {
    bridge.send = handle;
  },
}));

function pad({ disabled }: { disabled?: boolean } = {}) {
  const onDigit = vi.fn();
  const onDelete = vi.fn();
  renderHook(() => useTypedDigits({ onDigit, onDelete, disabled }));
  return { onDigit, onDelete };
}

it('takes the digits of a keyboard and its Backspace, and nothing else', () => {
  const { onDigit, onDelete } = pad();

  for (const key of ['1', 'a', ' ', '0', 'Backspace']) {
    bridge.send(key);
  }

  expect(onDigit.mock.calls).toEqual([['1'], ['0']]);
  expect(onDelete).toHaveBeenCalledOnce();
});

it('takes nothing while the pad is disabled', () => {
  const { onDigit, onDelete } = pad({ disabled: true });

  bridge.send('1');
  bridge.send('Backspace');

  expect(onDigit).not.toHaveBeenCalled();
  expect(onDelete).not.toHaveBeenCalled();
});
