import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BEHIND_PRESS_AREA, PressArea } from './press-area.component';

vi.mock('react-native', async (load) => {
  const actual = await load<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, OS: 'ios', isTV: true } };
});

describe('<PressArea> on a television', () => {
  it('is not there, where nothing is pressed but what has the focus', () => {
    const { container } = render(<PressArea onPress={() => undefined} />);

    expect(container.firstElementChild).toBeNull();
  });

  it('leaves the control behind it to the remote', () => {
    expect(BEHIND_PRESS_AREA).toBe('auto');
  });
});
