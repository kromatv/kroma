import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSeen } from './use-seen.hook.ts';
import { watchByHand } from './watcher.fixture.ts';

function Section() {
  const { target, isSeen } = useSeen<HTMLOutputElement>();
  return <output ref={target}>{isSeen ? 'seen' : 'ahead'}</output>;
}

const shown = () => screen.getByRole('status').textContent;

describe('useSeen', () => {
  it('waits until the element comes on screen, then stops watching', () => {
    const { enter, leave, forget } = watchByHand();
    render(<Section />);
    act(() => leave());
    expect(shown()).toBe('ahead');

    act(() => enter());

    expect(shown()).toBe('seen');
    expect(forget).toHaveBeenCalledTimes(1);
  });

  it('stops watching once it unmounts', () => {
    const { forget } = watchByHand();

    render(<Section />).unmount();

    expect(forget).toHaveBeenCalledTimes(1);
  });
});
