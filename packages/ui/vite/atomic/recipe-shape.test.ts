import { describe, expect, it } from 'vitest';
import { children, type Node, optional } from './ast.ts';
import { parseModule } from './module-scope.ts';
import { recipeLayers, styleSlotsOf } from './recipe-shape.ts';
import { Unstatic } from './unstatic.ts';

function callOf(source: string): Node {
  const program = parseModule(source, 'probe.ts');
  const [statement] = children(program, 'body');
  const call = statement && optional(statement, 'expression');
  if (!call) {
    throw new Error('no call');
  }
  return call;
}

function layersOf(config: string) {
  const source = `sv(${config})`;
  const [written] = children(callOf(source), 'arguments');
  if (!written) {
    throw new Error('no config');
  }
  const { flat, slots, layers } = recipeLayers(written);
  return { flat, slots, layers: layers.map((layer) => source.slice(layer.start, layer.end)) };
}

const slotsOf = (source: string) => styleSlotsOf(optional(callOf(source), 'typeArguments'));

describe('recipeLayers', () => {
  it('lists the base, every variant option and every compound style of a flat recipe', () => {
    const recipe = layersOf(`{
      base: { p: 1 },
      variants: { size: { sm: { p: 2 }, 'lg': { p: 3 } }, on: { true: { p: 4 } } },
      compound: [{ size: 'sm', on: true, style: { p: 5 } }],
    }`);

    expect(recipe).toEqual({
      flat: true,
      slots: ['root'],
      layers: ['{ p: 1 }', '{ p: 2 }', '{ p: 3 }', '{ p: 4 }', '{ p: 5 }'],
    });
  });

  it('names the slots of a slotted recipe', () => {
    const recipe = layersOf('{ slots: { root: { p: 1 }, icon: { size: 2 } } }');

    expect(recipe).toEqual({
      flat: false,
      slots: ['root', 'icon'],
      layers: ['{ root: { p: 1 }, icon: { size: 2 } }'],
    });
  });

  it('reads no meaning into a computed key', () => {
    const recipe = layersOf('{ base: { p: 1 }, [variants]: VARIANTS }');

    expect(recipe.layers).toEqual(['{ p: 1 }']);
  });

  it.each([
    ['CONFIG', 'a recipe not written inline'],
    ['{}', 'a recipe without inline slots'],
    ['{ slots: SLOTS }', 'a recipe without inline slots'],
    ['{ base: {}, variants: VARIANTS }', 'variants not written inline'],
    ['{ base: {}, variants: { size: SIZES } }', 'a variant group not written inline'],
    ['{ base: {}, compound: RULES }', 'compound not written inline'],
    ['{ base: {}, compound: [RULE] }', 'a compound rule not written inline'],
    ['{ base: {}, compound: [,] }', 'a compound rule not written inline'],
    ["{ base: {}, compound: [{ size: 'sm' }] }", 'a compound rule without style'],
  ])('says why %s cannot be read', (config, reason) => {
    expect(() => layersOf(config)).toThrow(new Unstatic(reason));
  });
});

describe('styleSlotsOf', () => {
  it('keeps the slots typed as a style and leaves the others out', () => {
    const slots = slotsOf(
      "svFor<{ root: StyleDecl; 'label': StyleDecl; icon: IconProps; n: number; bare }>()",
    );

    expect(slots).toEqual(new Set(['root', 'label']));
  });

  it('leaves out a computed key and a method', () => {
    expect(slotsOf('svFor<{ [key]: StyleDecl; root(): StyleDecl }>()')).toEqual(new Set());
  });

  it.each(['svFor()', 'svFor<Slots>()'])('answers null for %s', (source) => {
    expect(slotsOf(source)).toBeNull();
  });
});
