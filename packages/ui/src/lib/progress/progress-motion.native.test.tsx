import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Animated } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { ProgressRing } from '#ui/components/atoms/progress-ring';
import { arcPath } from '#ui/lib/progress/arc-path';
import { ringGeometry } from '#ui/lib/progress/ring';

vi.mock('#ui/lib/host/svg.component', () => ({
  Svg: ({ children }: { children?: ReactNode }) => <svg>{children}</svg>,
  Circle: () => <circle />,
  Path: ({ d }: { d: string }) => <path d={d} />,
}));

const drawn = () => document.querySelector('path')?.getAttribute('d');
const arcOf = (value: number) => arcPath(ringGeometry({ value }), value);

describe('the ring on native', () => {
  it('eases the arc to a new value', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { rerender } = render(<ProgressRing value={0.2} />);

    rerender(<ProgressRing value={0.4} />);

    expect(timing).toHaveBeenCalledTimes(1);
    expect(drawn()).toBe(arcOf(0.4));
  });

  it('draws the arc as a path, which every television draws', () => {
    render(<ProgressRing value={0.75} />);

    expect(drawn()).toBe(arcOf(0.75));
  });

  it('runs no animation for a value it is told not to ease', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { rerender } = render(<ProgressRing value={0.2} eased={false} />);

    rerender(<ProgressRing value={0.4} eased={false} />);

    expect(timing).not.toHaveBeenCalled();
    expect(drawn()).toBe(arcOf(0.4));
  });
});
