import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BEHIND_PRESS_AREA, PressArea } from './press-area.component';

const television = vi.hoisted(() => ({ pointerless: true }));

vi.mock('react-native', async (load) => {
  const actual = await load<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios', isTV: true } };
});
vi.mock('#ui/lib/press/control-platform', () => ({
  get POINTERLESS() {
    return television.pointerless;
  },
}));

describe('<PressArea> on a television', () => {
  it('is not there, where nothing is pressed but what has the focus', () => {
    television.pointerless = true;

    const { container } = render(<PressArea onPress={() => undefined} />);

    expect(container.firstElementChild).toBeNull();
  });

  it('answers the mouse of a computer, which runs the same app', () => {
    television.pointerless = false;
    const onPress = vi.fn();
    const { container } = render(<PressArea onPress={onPress} />);

    fireEvent.click(container.firstElementChild ?? document.body);

    expect(onPress).toHaveBeenCalledOnce();
  });

  it('leaves the control behind it to the remote', () => {
    expect(BEHIND_PRESS_AREA).toBe('auto');
  });
});
