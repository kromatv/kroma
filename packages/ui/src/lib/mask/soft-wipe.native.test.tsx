import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { SoftWipe } from './soft-wipe.component';

vi.mock('react-native-svg', () => import('./native-mask.fixture'));
vi.mock('./stable-masked-view.component', () => import('./native-mask.fixture'));

const wipe = (side: 'left' | 'right') =>
  render(
    <SoftWipe soft={200} side={side}>
      <Text>A film</Text>
    </SoftWipe>,
  );

describe('<SoftWipe> on a device', () => {
  it('masks the picture with a ramp from nothing to whole', () => {
    wipe('left');

    const stops = screen.getAllByText(/ at /).map((stop) => stop.textContent);

    expect(screen.getByTestId('content').textContent).toBe('A film');
    expect(stops[0]).toMatch(/ 1 at 0$/);
    expect(stops.at(-1)).toMatch(/ 0 at 1$/);
  });

  it('reaches past the side its edge is on', () => {
    const { unmount } = wipe('left');
    const left = declared(screen.getByTestId('masked'), 'left');
    unmount();
    wipe('right');

    expect(left).toBe('-200px');
    expect(declared(screen.getByTestId('masked'), 'right')).toBe('-200px');
  });
});
