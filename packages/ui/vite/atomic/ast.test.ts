import { describe, expect, it } from 'vitest';
import { child, children, cookedOf, elements, isNode, nameOf, optional } from './ast.ts';

const leaf = { type: 'Literal', start: 1, end: 2, value: 4 };
const node = { type: 'Array', start: 0, end: 3, first: leaf, none: null, list: [leaf, null] };

describe('the syntax tree readers', () => {
  it('tells a node from any other value', () => {
    expect(isNode(leaf)).toBe(true);
    expect([null, undefined, 'type', {}, { type: 4 }].some(isNode)).toBe(false);
  });

  it('reads one field, null where nothing is written', () => {
    expect(optional(node, 'first')).toBe(leaf);
    expect(optional(node, 'none')).toBeNull();
    expect(child(node, 'first')).toBe(leaf);
  });

  it('names the node and the field when a required one is missing', () => {
    expect(() => child(node, 'none')).toThrow('a Array without its none');
  });

  it('keeps the holes of a list or leaves them out', () => {
    expect(elements(node, 'list')).toEqual([leaf, null]);
    expect(children(node, 'list')).toEqual([leaf]);
    expect(elements(node, 'first')).toEqual([]);
  });

  it('spells the name of an identifier and of a string key', () => {
    expect(nameOf({ ...leaf, name: 'gap' })).toBe('gap');
    expect(nameOf(leaf)).toBe('4');
  });

  it('reads the text of a template part, empty for anything else', () => {
    expect(cookedOf({ ...leaf, value: { cooked: 'x-', raw: 'x-' } })).toBe('x-');
    expect(cookedOf({ ...leaf, value: null })).toBe('');
    expect(cookedOf(leaf)).toBe('');
  });
});
