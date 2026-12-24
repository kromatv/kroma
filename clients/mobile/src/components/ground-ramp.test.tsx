// @vitest-environment jsdom

import { declared } from '@kromatv/ui/testing';
import { cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { GroundRamp } from './ground-ramp.component';

afterEach(cleanup);

function ramp(props: Partial<ComponentProps<typeof GroundRamp>> = {}) {
  const { container } = render(<GroundRamp from={1} to={0} {...props} />);
  const drawn = container.firstElementChild;
  if (!drawn) {
    throw new Error('no ramp drawn');
  }
  return drawn;
}

describe('the page ground thinning out', () => {
  it.each([
    ['down the page', {}, 'to bottom'],
    ['across a row', { direction: 'across' }, 'to right'],
  ] as const)('goes %s', (_where, props, side) => {
    expect(declared(ramp(props), 'background-image')).toContain(side);
  });

  it('takes the box it is given and lets every touch through', () => {
    const drawn = ramp({ style: { height: 40 } });

    expect(declared(drawn, 'height')).toBe('40px');
    expect(declared(drawn, 'pointer-events')).toBe('none');
  });
});
