// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { Focusable } from './focusable.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function PressedAsDrawn({ onPress }: Readonly<{ onPress?: () => void }>) {
  useLayoutEffect(() => {
    screen.getByLabelText('Save').click();
  });
  return <Focusable label="Save" onPress={onPress} />;
}

describe('a control that turns ready', () => {
  it('answers a press on the frame that draws it ready', () => {
    const onPress = vi.fn();
    const { rerender } = render(<PressedAsDrawn />);

    rerender(<PressedAsDrawn onPress={onPress} />);

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
