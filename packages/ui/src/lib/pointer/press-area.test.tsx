import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PressArea } from './press-area.component';

describe('<PressArea>', () => {
  it('answers a press without being a control of its own', () => {
    const onPress = vi.fn();
    const { container } = render(<PressArea onPress={onPress} />);

    fireEvent.click(container.firstElementChild ?? document.body);

    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.firstElementChild?.getAttribute('tabindex')).toBe('-1');
  });

  it('leaves the focus where it was when it is pressed', () => {
    const { container } = render(<PressArea onPress={vi.fn()} />);

    const isLeftToTheBrowser = fireEvent.mouseDown(container.firstElementChild ?? document.body);

    expect(isLeftToTheBrowser).toBe(false);
  });
});
