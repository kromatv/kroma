import { describe, expect, it } from 'vitest';
import type { WidgetNode } from '../template/schema';
import { nodesOf, oneNode } from './children';
import { Fragment, jsx, jsxs } from './jsx-runtime';

const MARK: WidgetNode = { type: 'mark', size: 20 };
const GAP: WidgetNode = { type: 'spacer' };

const markOf = ({ size }: { size: number }): WidgetNode => ({ type: 'mark', size });

describe('what a widget part holds', () => {
  it('is nothing for a blank', () => {
    expect([nodesOf(undefined), nodesOf(null), nodesOf(false)]).toEqual([[], [], []]);
  });

  it('is every node of its lists, without the blanks a condition left', () => {
    expect(nodesOf([MARK, false, [GAP, null, undefined], []])).toEqual([MARK, GAP]);
  });

  it('is one node for a part that wraps one, or a column of several', () => {
    expect(oneNode([null, MARK])).toBe(MARK);
    expect(oneNode([MARK, GAP])).toEqual({
      type: 'stack',
      axis: 'column',
      children: [MARK, GAP],
    });
    expect(oneNode(undefined)).toEqual({ type: 'stack', axis: 'column', children: [] });
  });
});

describe('the JSX a widget file is written in', () => {
  it('calls a part at once with its props', () => {
    expect(jsx(markOf, { size: 12 })).toEqual({ type: 'mark', size: 12 });
    expect(jsxs).toBe(jsx);
  });

  it('unwraps a fragment into its nodes', () => {
    expect(Fragment({ children: [MARK, [GAP]] })).toEqual([MARK, GAP]);
    expect(Fragment({})).toEqual([]);
  });
});
