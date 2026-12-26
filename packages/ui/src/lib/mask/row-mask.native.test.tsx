import type { TextDirection } from '@kromatv/i18n';
import { render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { DirectionContext } from '#ui/lib/language/direction';
import { declared } from '#ui/testing';
import { RowMask } from './row-mask.component';

vi.mock('#ui/lib/style/css', () => import('#ui/lib/style/css.web'));
vi.mock('./stable-masked-view.component', () => import('./native-mask.fixture'));

const GONE = document.createElement('div');
const FADE = { start: true, end: false, reach: 32, ramp: 100 };

function mask(dir: TextDirection = 'ltr') {
  render(
    <DirectionContext value={dir}>
      <RowMask fade={FADE} style={{ top: 8 }}>
        <Text>tiles</Text>
      </RowMask>
    </DirectionContext>,
  );
  const [left = GONE, middle = GONE, right = GONE] = screen.getByTestId('mask').children;
  return { left, middle, right };
}

const sheetOver = (end: Element) => declared(end.firstElementChild ?? GONE, 'opacity');

describe('<RowMask>', () => {
  it('masks the box it is given', () => {
    mask();

    expect(declared(screen.getByTestId('masked'), 'top')).toBe('8px');
    expect(screen.getByTestId('masked').textContent).toBe('tiles');
  });

  it('hides what is past the row, and has it whole again where the ramp ends', () => {
    const { left, right } = mask();

    const rising = declared(left, 'background-image');
    expect(rising).toContain('linear-gradient(to right, rgba(0, 0, 0, 0) 32px');
    expect(rising).toContain('rgb(0, 0, 0) 132px');
    expect(declared(right, 'background-image')).toContain('linear-gradient(to left');
    expect([left, right].map((end) => declared(end, 'width'))).toEqual(['132px', '132px']);
  });

  it('leaves no gap between the ramps and what is whole', () => {
    const { left, middle, right } = mask();

    expect([left, right].map((end) => declared(end, 'position'))).toEqual(['absolute', 'absolute']);
    expect([declared(left, 'left'), declared(right, 'right')]).toEqual(['0px', '0px']);
    expect([declared(middle, 'left'), declared(middle, 'right')]).toEqual(['132px', '132px']);
    expect([left, middle, right].map((part) => declared(part, 'top'))).toEqual(
      Array(3).fill('0px'),
    );
    expect([left, middle, right].map((part) => declared(part, 'bottom'))).toEqual(
      Array(3).fill('0px'),
    );
  });

  it.each([
    ['ltr', '0', '1'],
    ['rtl', '1', '0'],
  ] as const)('keeps whole an end with nothing behind it, where the line runs %s', (dir, l, r) => {
    const { left, right } = mask(dir);

    expect([sheetOver(left), sheetOver(right)]).toEqual([l, r]);
  });
});
