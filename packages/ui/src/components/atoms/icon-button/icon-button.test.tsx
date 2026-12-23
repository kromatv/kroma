// @vitest-environment jsdom
import { cleanup, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { ButtonGroup } from '#ui/components/molecules/button-group';
import { CONTROL, controlRadius } from '#ui/lib/field/field-shell';
import { onScreen } from '#ui/testing';
import { IconButton } from './icon-button.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

afterEach(cleanup);

const button = (label = 'Close') => screen.getByLabelText(label);
const box = (label?: string) => {
  const { width, height, borderTopLeftRadius } = getComputedStyle(button(label));
  return [width, height, borderTopLeftRadius];
};
const glyph = () => button().querySelector('svg')?.getAttribute('width');

describe('the box of an icon button', () => {
  it('is a round one, as tall as the controls of the app', () => {
    render(<IconButton icon="x" label="Close" />);

    const side = `${CONTROL.md.height}px`;
    expect(box()).toEqual([side, side, 'var(--radius-pill)']);
  });

  it('is as wide as it is asked to be, with a glyph of two fifths', () => {
    render(<IconButton icon="x" label="Close" diameter={60} radius={8} />);

    expect(box()).toEqual(['60px', '60px', '8px']);
    expect(glyph()).toBe('24');
  });

  it('has no corner at all when it is asked for none', () => {
    render(
      <>
        <IconButton icon="x" label="Close" />
        <IconButton icon="plus" label="Add" radius={0} />
      </>,
    );

    expect([box()[2], box('Add')[2]]).toEqual(['var(--radius-pill)', '0px']);
  });

  it('is square on a row of controls', () => {
    render(<IconButton icon="x" label="Close" control="sm" />);

    const side = `${CONTROL.sm.height}px`;
    expect(box()).toEqual([side, side, `${controlRadius(CONTROL.sm)}`]);
  });

  it('takes the size of its group', () => {
    render(
      <ButtonGroup.Root label="Actions" size="tv">
        <IconButton icon="x" label="Close" />
        <IconButton icon="plus" label="Add" />
      </ButtonGroup.Root>,
    );

    expect(box().slice(0, 2)).toEqual([`${CONTROL.tv.height}px`, `${CONTROL.tv.height}px`]);
    expect(box('Add')[2]).toBe('0px');
  });
});

describe('what an icon button shows', () => {
  it('is a glyph of the size it was given', () => {
    render(<IconButton icon="x" label="Close" glyph={12} />);

    expect(glyph()).toBe('12');
  });

  it('is the content passed to it, in place of a glyph', () => {
    render(
      <IconButton icon="x" label="Close">
        <Text>2x</Text>
      </IconButton>,
    );

    expect(button().textContent).toBe('2x');
    expect(glyph()).toBeUndefined();
  });

  it('is nothing when it is given neither', () => {
    render(<IconButton label="Close" />);

    expect(button().textContent).toBe('');
    expect(glyph()).toBeUndefined();
  });
});
