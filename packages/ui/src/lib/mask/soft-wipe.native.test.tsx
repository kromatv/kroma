import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { SoftWipe } from './soft-wipe.component';

vi.mock('#ui/lib/style/css', () => import('#ui/lib/style/css.web'));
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

    const edge = screen.getByTestId('mask').querySelector('[style*="gradient"]') ?? document.body;
    const ramp = declared(edge, 'background-image');

    expect(screen.getByTestId('content').textContent).toBe('A film');
    expect(ramp).toMatch(/^linear-gradient\(to right, rgba\(0, 0, 0, 0\) 0px/);
    expect(ramp).toMatch(/rgb\(0, 0, 0\) 200px\)$/);
    expect(declared(edge, 'width')).toBe('200px');
  });

  it('turns its ramp round with its edge', () => {
    wipe('right');

    const edge = screen.getByTestId('mask').querySelector('[style*="gradient"]') ?? document.body;

    expect(declared(edge, 'background-image')).toContain('linear-gradient(to left');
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
