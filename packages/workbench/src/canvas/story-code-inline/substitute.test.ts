import { describe, expect, it } from 'vitest';
import { substitute } from './substitute';

const call = { names: ['label', 'busy'], bag: null, args: { label: 'HDR', busy: false } };

describe('substitute', () => {
  it('writes every parameter back where the markup names it', () => {
    expect(substitute('<X a={label}>{label}</X>', call)).toEqual({
      text: '<X a="HDR">HDR</X>',
      whole: true,
    });
  });

  it('spreads the bag as the attributes it holds', () => {
    expect(substitute('<X {...args} />', { names: ['args'], bag: 'args', args: { a: 1 } })).toEqual(
      { text: '<X a={1} />', whole: true },
    );
  });

  it('keeps the branch the canvas took, and writes the args inside it', () => {
    const text = '<X>{busy ? <Busy /> : <Label text={label} />}</X>';

    expect(substitute(text, call)).toEqual({ text: '<X><Label text="HDR" /></X>', whole: true });
    expect(substitute(text, { ...call, args: { label: 'HDR', busy: true } }).text).toBe(
      '<X><Busy /></X>',
    );
  });

  it('leaves nothing where the branch taken is empty', () => {
    expect(substitute('<X>{busy ? <Busy /> : null}</X>', call).text).toBe('<X></X>');
    expect(substitute('<X>{busy ? <Busy /> : undefined}</X>', call).text).toBe('<X></X>');
  });

  it('is not whole when a branch it kept needs an arg it cannot write', () => {
    expect(substitute('{busy ? null : <X a={label.length} />}', call)).toEqual({
      text: '<X a={label.length} />',
      whole: false,
    });
  });

  it('is not whole once one of several holes is left standing', () => {
    expect(substitute('<X a={label.length} b={label} />', call)).toEqual({
      text: '<X a={label.length} b="HDR" />',
      whole: false,
    });
  });

  it('leaves alone what needs none of the args, and stays whole', () => {
    const text = '<X a={open ? 1 : 2} b={LIMIT} />';

    expect(substitute(text, call)).toEqual({ text, whole: true });
  });

  it('stops at a brace that never closes', () => {
    expect(substitute('<X a={label} b={label', call)).toEqual({
      text: '<X a="HDR" b={label',
      whole: false,
    });
  });
});
