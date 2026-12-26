import type { TextDirection } from '@kromatv/i18n';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DirectionContext } from '#ui/lib/language/direction';
import { declared } from '#ui/testing';
import { RowCover } from './row-cover.component';
import type { RowFade } from './row-fade';
import { useRowMask } from './row-mask.hook';

vi.mock('#ui/lib/style/css', () => import('#ui/lib/style/css.web'));

const FADE: RowFade = { start: true, end: false, reach: 32, ramp: 100 };

function covers(dir: TextDirection = 'ltr') {
  const { container } = render(
    <DirectionContext value={dir}>
      <RowCover {...FADE} />
    </DirectionContext>,
  );
  return [...container.children];
}

const each = (drawn: Element[], property: string) => drawn.map((el) => declared(el, property));

describe('<RowCover>', () => {
  it('covers only the end that has more behind it', () => {
    expect(each(covers(), 'opacity')).toEqual(['1', '0']);
  });

  it('reaches as far past the row as the box that clips it, and as far in as the ramp', () => {
    expect(each(covers(), 'width')).toEqual(['132px', '132px']);
  });

  it('lies over the row from its top to its bottom, out to the edge of that box', () => {
    const drawn = covers();

    expect(each(drawn, 'position')).toEqual(['absolute', 'absolute']);
    expect(each(drawn, 'top')).toEqual(['0px', '0px']);
    expect(each(drawn, 'bottom')).toEqual(['0px', '0px']);
    expect(each(drawn, 'left')).toEqual(['-32px', null]);
    expect(each(drawn, 'right')).toEqual([null, '-32px']);
  });

  it.each([
    ['ltr', ['right', 'left']],
    ['rtl', ['left', 'right']],
  ] as const)('thins out into the row where the line runs %s', (dir, [start, end]) => {
    const [first, last] = each(covers(dir), 'background-image');

    expect(first).toContain(`linear-gradient(to ${start}, rgb(10, 10, 12) 32px`);
    expect(first).toContain('rgba(10, 10, 12, 0) 132px');
    expect(last).toContain(`linear-gradient(to ${end}`);
  });

  it('stands in for a mask, which a row cannot wear here', () => {
    expect(useRowMask(FADE)).toBeNull();
  });
});
