import { describe, expect, it } from 'vitest';
import { asAttribute, asChild, attributes } from './literal';

describe('asAttribute', () => {
  it('quotes a string and braces a number or a flag', () => {
    expect(asAttribute('HDR')).toBe('"HDR"');
    expect(asAttribute(4)).toBe('{4}');
    expect(asAttribute(false)).toBe('{false}');
  });

  it('has nothing to write for a value with no literal', () => {
    expect(asAttribute([1])).toBeNull();
    expect(asAttribute(undefined)).toBeNull();
  });
});

describe('asChild', () => {
  it('writes a string, a number or a flag as bare text', () => {
    expect(asChild('HDR')).toBe('HDR');
    expect(asChild(0)).toBe('0');
    expect(asChild(true)).toBe('true');
  });

  it('has nothing to write for a value with no literal', () => {
    expect(asChild({ a: 1 })).toBeNull();
  });
});

describe('attributes', () => {
  it('writes one attribute per arg, a flag that is on by its name alone', () => {
    expect(attributes({ label: 'HDR', count: 4, block: true, busy: false })).toBe(
      'label="HDR" count={4} block busy={false}',
    );
  });

  it('leaves out an arg that says nothing', () => {
    expect(attributes({ a: undefined, b: null, c: '', d: 0 })).toBe('d={0}');
  });

  it('writes none of the bag when one arg has no literal', () => {
    expect(attributes({ label: 'HDR', rows: [1, 2] })).toBeNull();
  });
});
