// @vitest-environment jsdom
//
// The web half of the pair, where the whole point is WHICH property carries the
// motion: a transitioned inset and dash offset, and a compiled keyframe for the
// indeterminate sweep, never a per-frame JS write.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Progress } from '#ui/components/atoms/progress';
import { ProgressRing } from '#ui/components/atoms/progress-ring';
import { color } from '#ui/core/color';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { declared } from '#ui/testing';
import { ProgressFill } from './progress-motion.component';
import { ringGeometry } from './ring';

afterEach(cleanup);

function only(container: HTMLElement, selector: string): HTMLElement & SVGElement {
  const el = container.querySelector(selector);
  if (!el) {
    throw new Error(`no ${selector} was rendered`);
  }
  return el as HTMLElement & SVGElement;
}

const barIn = (container: HTMLElement) => only(container, '[role=progressbar] > div');
// The track is drawn first, the arc over it.
const arcIn = (container: HTMLElement) => only(container, 'circle + circle');

describe('ProgressFill', () => {
  it('insets the trailing edge to the value, and transitions that inset', () => {
    const { container } = render(<ProgressFill value={0.25} style={null} />);
    const fill = only(container, 'div');
    expect(fill.style.right).toBe('75%');
    expect(declared(fill, 'transition-property')).toContain('right');
  });

  it('insets the left edge in a language written right to left, and transitions it too', () => {
    const { container } = render(
      <DirectionRoot locale="ar">
        <ProgressFill value={0.25} style={null} />
      </DirectionRoot>,
    );
    const fill = only(container, '[dir=rtl] > div');
    expect(fill.style.left).toBe('75%');
    expect(declared(fill, 'transition-property')).toContain('left');
  });

  it('reaches the far edge at 1 and shows nothing at 0', () => {
    const { container: full } = render(<ProgressFill value={1} style={null} />);
    expect(only(full, 'div').style.right).toBe('0%');
    const { container: empty } = render(<ProgressFill value={0} style={null} />);
    expect(only(empty, 'div').style.right).toBe('100%');
  });
});

describe('the ring', () => {
  it('transitions the dash offset the value drives', () => {
    const { container } = render(<ProgressRing value={0.5} />);
    const arc = arcIn(container);
    expect(declared(arc, 'transition-property')).toContain('stroke-dashoffset');
    expect(arc.getAttribute('stroke-dashoffset')).toBe(
      String(ringGeometry({ value: 0.5 }).dashOffset),
    );
  });

  it('paints the colour a token names rather than the token itself', () => {
    const { container } = render(<ProgressRing value={0.5} track="text/15" fill="text/70" />);

    expect(arcIn(container).getAttribute('stroke')).toBe(color('text/70'));
    expect(only(container, 'circle').getAttribute('stroke')).toBe(color('text/15'));
  });

  it('draws each value as it comes when it is not eased', () => {
    const { container } = render(<ProgressRing value={0.5} eased={false} />);

    expect(declared(arcIn(container), 'transition-property')).toBeFalsy();
  });

  it('spins a fixed arc when indeterminate, rather than one stuck at zero', () => {
    const { container } = render(<ProgressRing indeterminate />);
    const arc = arcIn(container);
    const { circumference, dashOffset } = ringGeometry({ value: 0.25 });
    expect(arc.getAttribute('stroke-dashoffset')).toBe(String(dashOffset));
    expect(dashOffset).toBeLessThan(circumference);
    expect(declared(only(container, 'div'), 'animation-name')).toBeTruthy();
  });
});

describe('the bar', () => {
  it('keeps a determinate fill pinned to the track left edge', () => {
    const bar = barIn(render(<Progress value={0.42} />).container);
    expect(getComputedStyle(bar).left).toBe('0px');
    expect(Number.parseFloat(bar.style.right)).toBeCloseTo(58);
  });

  it('sweeps a segment of its own width when indeterminate', () => {
    const bar = barIn(render(<Progress indeterminate />).container);
    // The keyframes and the segment's width are compiled rules, so they arrive
    // as classes; only the duration is written inline.
    expect(declared(bar, 'animation-name')).toBeTruthy();
    expect(declared(bar, 'width')).toBeTruthy();
    expect(declared(bar, 'animation-duration')).toBe('1200ms');
    expect(bar.style.right).toBe('');
  });
});
