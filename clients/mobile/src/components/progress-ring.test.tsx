import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressRing } from './progress-ring.component';

const drawnAt = (progress: number) => {
  const { container, unmount } = render(<ProgressRing progress={progress} size={36} />);
  const width = container.querySelector('svg')?.getAttribute('width');
  unmount();
  return width;
};

describe('ProgressRing', () => {
  it('is as wide before the share is known as after', () => {
    expect([drawnAt(-1), drawnAt(0.4)]).toEqual(['36', '36']);
  });

  it('turns while the share is not known', () => {
    render(<ProgressRing progress={-1} />);

    expect(screen.getByRole('progressbar').getAttribute('aria-busy')).toBe('true');
  });
});
