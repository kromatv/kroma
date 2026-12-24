import { StyleSheet } from 'react-native';
import { describe, expect, it } from 'vitest';
import type { ResolvedNode } from '../resolve/resolve';
import { filling, flexOf, placement } from './placement';
import { SAMPLE_BUNDLE } from './sample.fixture';

const { tokens } = SAMPLE_BUNDLE;

const TEXT: ResolvedNode = { type: 'text', value: 'x', role: 'title' };
const MARK: ResolvedNode = { type: 'mark', size: 20 };
const BAR: ResolvedNode = { type: 'progress', value: 0.4 };
const GAP: ResolvedNode = { type: 'spacer', size: 'md' };
const PUSH: ResolvedNode = { type: 'spacer' };
const IMAGE = { type: 'image', source: 'a.jpg', fit: 'cover' } as const;
const WIDE: ResolvedNode = { ...IMAGE, width: 40 };
const GROWN: ResolvedNode = { ...IMAGE, width: 40, aspect: 1, grow: true };
const RATIO: ResolvedNode = { ...IMAGE, aspect: 1.5 };

const stack = (
  axis: 'row' | 'column' | 'layer',
  children: ResolvedNode[],
  rest = {},
): ResolvedNode => ({
  type: 'stack',
  axis,
  children,
  ...rest,
});

const link = (child: ResolvedNode): ResolvedNode => ({ type: 'link', href: '/x', child });

const flat = (node: ResolvedNode, axis: 'row' | 'column' = 'row') =>
  StyleSheet.flatten(placement(node, axis, tokens));

describe('which ways a node takes all the room it is offered', () => {
  const NONE = { width: false, height: false };
  const WIDTH = { width: true, height: false };
  const HEIGHT = { width: false, height: true };
  const BOTH = { width: true, height: true };

  it.each([
    ['a text', TEXT, NONE],
    ['a mark', MARK, NONE],
    ['an image of no size', IMAGE, BOTH],
    ['an image with a width', WIDE, HEIGHT],
    ['an image with a ratio', RATIO, HEIGHT],
    ['an image with both', { ...WIDE, aspect: 2 }, NONE],
    ['a sized spacer', GAP, NONE],
    ['a spacer', PUSH, WIDTH],
    ['a link to a bar', link(BAR), WIDTH],
    ['an empty layer', stack('layer', []), NONE],
    ['a layer over a bar', stack('layer', [BAR, IMAGE]), WIDTH],
    ['a row of a text and a bar', stack('row', [TEXT, BAR]), WIDTH],
    ['a column of a text and a spacer', stack('column', [TEXT, PUSH]), HEIGHT],
    ['a row that spreads', stack('row', [TEXT], { justify: 'between' }), WIDTH],
    ['a column that spreads', stack('column', [TEXT], { justify: 'end' }), HEIGHT],
    ['a row that does not', stack('row', [TEXT], { justify: 'start' }), NONE],
  ])('%s, along a row', (_, node, expected) => {
    expect(flexOf(node, 'row')).toEqual(expected);
  });

  it.each([
    ['a bar', BAR, WIDTH],
    ['an image with a ratio', RATIO, WIDTH],
    ['a spacer', PUSH, HEIGHT],
  ])('%s, along a column', (_, node, expected) => {
    expect(flexOf(node, 'column')).toEqual(expected);
  });
});

describe('how a node sits in a row or a column', () => {
  it.each([
    ['a mark', MARK, { width: 20, height: 20 }],
    ['an image with a width', WIDE, { width: 40 }],
    ['an image with a ratio', RATIO, { aspectRatio: 1.5 }],
    ['a sized spacer', GAP, { width: tokens.space.md }],
    ['a link to a mark', link(MARK), {}],
    ['a layer over a mark', stack('layer', [MARK, TEXT]), {}],
  ])('%s keeps its own size', (_, node, size) => {
    expect(flat(node)).toMatchObject({ ...size, flexShrink: 0 });
  });

  it.each([
    ['a text', TEXT],
    ['a spacer', PUSH],
    ['an image of no size', IMAGE],
    ['a link to a text', link(TEXT)],
    ['an empty layer', stack('layer', [])],
    ['a row of marks', stack('row', [MARK])],
  ])('%s gives way when there is no room', (_, node) => {
    expect(flat(node)).toMatchObject({ flexShrink: 1 });
  });

  it('takes the height of a sized spacer in a column', () => {
    expect(flat(GAP, 'column')).toMatchObject({ height: tokens.space.md });
  });

  it.each([
    ['a spacer', PUSH],
    ['a text column told to grow', stack('column', [TEXT], { grow: true })],
    ['a sized image told to grow', GROWN],
    ['a link to one', link(stack('column', [TEXT], { grow: true }))],
  ])('%s takes the room left along the row', (_, node) => {
    expect(flat(node)).toMatchObject({ flexGrow: 1, flexBasis: 0 });
  });

  it('stretches a bar across a column, and leaves a text at its own width', () => {
    expect(flat(BAR, 'column')).toMatchObject({ alignSelf: 'stretch' });
    expect(flat(TEXT, 'column')).not.toHaveProperty('alignSelf');
    expect(flat(TEXT, 'column')).not.toHaveProperty('flexGrow');
  });
});

describe('a node filling the frame it was given', () => {
  it('fills it, still at its own size where it has one', () => {
    expect(StyleSheet.flatten(filling(TEXT, tokens))).toEqual({
      flexGrow: 1,
      alignSelf: 'stretch',
    });
    expect(StyleSheet.flatten(filling(MARK, tokens))).toMatchObject({ width: 20, height: 20 });
  });
});
