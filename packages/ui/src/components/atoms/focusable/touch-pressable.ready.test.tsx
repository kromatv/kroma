// @vitest-environment jsdom

import { screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { inputHost } from '#ui/input-host.fixture';
import { Focusable } from './focusable.component';

const { render } = inputHost();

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
