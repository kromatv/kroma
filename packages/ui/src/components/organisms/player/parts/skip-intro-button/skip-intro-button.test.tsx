// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { onScreen, wearsRing } from '#ui/testing';
import { SkipIntroButton } from './skip-intro-button.component';

const pill = () => screen.queryByRole('button', { name: 'Skip Intro' });

function press(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('the skip-intro pill', () => {
  it('takes the remote as the intro starts, so OK skips it', () => {
    const onSkip = vi.fn();
    const onFocus = vi.fn();
    const drawn = ({ visible }: { visible: boolean }) =>
      onScreen(<SkipIntroButton visible={visible} lift={120} onSkip={onSkip} onFocus={onFocus} />, {
        remote: true,
      });
    const { rerender } = render(drawn({ visible: false }));
    expect(pill()).toBeNull();

    rerender(drawn({ visible: true }));
    press('Enter');

    expect(wearsRing(pill())).toBe(true);
    expect(onFocus).toHaveBeenCalled();
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
