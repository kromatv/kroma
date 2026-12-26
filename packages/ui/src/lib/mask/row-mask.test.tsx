import { render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { describe, expect, it } from 'vitest';
import { DirectionContext } from '#ui/lib/language/direction';
import { declared } from '#ui/testing';
import type { RowFade } from './row-fade';
import { useRowMask } from './row-mask.hook.web';

const REACH = 32;
const RAMP = 100;
const DEPTH = REACH + RAMP;

function Row(ends: Readonly<Pick<RowFade, 'start' | 'end'>>) {
  return <View testID="row" style={useRowMask({ ...ends, reach: REACH, ramp: RAMP })} />;
}

function maskOf(property: 'image' | 'position' | 'size'): string {
  return declared(screen.getByTestId('row'), `mask-${property}`) ?? '';
}

const widened = (px: number) => `calc(100% + ${px}px) 100%`;

describe('useRowMask', () => {
  it('leaves a row that never faded without a mask', () => {
    render(<Row start={false} end={false} />);

    expect(maskOf('image')).toBe('none');
  });

  it('hides what is past the row, and has it whole again where the ramp ends', () => {
    render(<Row start end />);

    const image = maskOf('image').replaceAll(' ', '');
    expect(image).toContain(`linear-gradient(90deg,rgba(0,0,0,0)${REACH}px`);
    expect(image).toContain(`rgb(0,0,0)${DEPTH}px,rgb(0,0,0)calc(100%-${DEPTH}px)`);
    expect(image).toContain(`rgba(0,0,0,0)calc(100%-${REACH}px))`);
  });

  it.each([
    [{ start: true, end: true }, 0, 0],
    [{ start: true, end: false }, 0, DEPTH],
    [{ start: false, end: true }, DEPTH, DEPTH],
  ])('fades %o, the ramp of a whole end slid out of the box', (ends, before, both) => {
    render(<Row {...ends} />);

    expect(Number.parseInt(maskOf('position'), 10)).toBe(before === 0 ? 0 : -before);
    expect(maskOf('size')).toBe(widened(both));
  });

  it('fades the start on the right where the line runs right to left', () => {
    render(
      <DirectionContext value="rtl">
        <Row start end={false} />
      </DirectionContext>,
    );

    expect(maskOf('position')).toContain(`-${DEPTH}px`);
  });

  it('slides the ramps out rather than dropping the mask once it has faded', () => {
    const { rerender } = render(<Row start end />);

    rerender(<Row start={false} end={false} />);

    expect(maskOf('image')).toContain('linear-gradient');
    expect(maskOf('size')).toBe(widened(DEPTH * 2));
  });
});
