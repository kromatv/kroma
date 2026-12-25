type Values = Record<string, unknown>;

interface Kit {
  style: (decl: object) => object;
  styles: (set: object) => unknown;
  sv: (config: object) => unknown;
}

function isBag(value: unknown): value is Values {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype &&
    !('$$typeof' in value)
  );
}

function bagOf(value: unknown): Values {
  return isBag(value) ? value : {};
}

function isCondition(key: string): boolean {
  return /^(@|:|group:)/.test(key);
}

function isSide(axis: string | undefined): axis is '' | 'x' | 'y' {
  return axis === '' || axis === 'x' || axis === 'y';
}

function finerSides(name: string): string[] {
  const [, family, axis] = /^([mp])([xy]?)$/.exec(name) ?? [];
  const sides = { '': ['x', 'y', 's', 'e', 't', 'b'], x: ['s', 'e'], y: ['t', 'b'] };
  return family && isSide(axis) ? sides[axis].map((side) => family + side) : [];
}

function valuePerStep(layers: readonly (readonly [string, Values])[]): Values {
  const stated: Record<string, Values> = {};
  for (const [step, values] of layers) {
    for (const [name, value] of Object.entries(values)) {
      const covered = finerSides(name).filter((side) => side in stated && !(side in values));
      for (const key of [name, ...covered]) {
        stated[key] = { ...stated[key], [step]: value };
      }
    }
  }
  return Object.fromEntries(
    Object.entries(stated).map(([key, { base, ...wider }]) => [
      key,
      Object.keys(wider).length === 0 ? base : { base, ...wider },
    ]),
  );
}

function valuePerCondition(decl: Values): Values {
  const layers = ['base', 'md', 'lg', 'tv'].map(
    (step) => [step, step === 'base' ? decl : bagOf(decl[`@${step}`])] as const,
  );
  const plain = (layer: Values) =>
    Object.fromEntries(Object.entries(layer).filter(([key]) => !isCondition(key)));
  const states = ['hover', 'focus', 'press', 'disabled'].flatMap((state) => {
    const inState = valuePerStep(layers.map(([step, layer]) => [step, bagOf(layer[`:${state}`])]));
    return Object.keys(inState).length === 0 ? [] : [[`_${state}`, inState]];
  });
  return {
    ...valuePerStep(layers.map(([step, layer]) => [step, plain(layer)])),
    ...Object.fromEntries(states),
  };
}

function restated(stated: unknown): unknown {
  if (Array.isArray(stated)) {
    return stated.map(restated);
  }
  if (!isBag(stated)) {
    return stated;
  }
  return Object.keys(stated).some(isCondition)
    ? valuePerCondition(stated)
    : Object.fromEntries(Object.entries(stated).map(([key, value]) => [key, restated(value)]));
}

function own(value: unknown): PropertyDescriptor {
  return { value, enumerable: true };
}

/**
 * `kit` as a module written for this one can use it: a kit that knows no block
 * per condition (a server or an app up to 0.1.40) is handed the value per
 * condition it reads instead, without the states of the control around, which it
 * cannot follow.
 */
export function kitForBlocks<K extends Kit>(kit: K): K {
  if (!('@md' in kit.style({ '@md': {} }))) {
    return kit;
  }
  const sv = (config: object) => kit.sv(Object(restated(config)));
  return Object.create(kit, {
    style: own((decl: object) => kit.style(Object(restated(decl)))),
    styles: own((set: object) => kit.styles(Object(restated(set)))),
    sv: own(sv),
    svFor: own(() => sv),
  });
}

/** The name {@link KIT_FOR_BLOCKS_SOURCE} declares its function under. */
export const KIT_FOR_BLOCKS = kitForBlocks.name;

/** `kitForBlocks` as the source a module's bundle carries. */
export const KIT_FOR_BLOCKS_SOURCE = [
  isBag,
  bagOf,
  isCondition,
  isSide,
  finerSides,
  valuePerStep,
  valuePerCondition,
  restated,
  own,
  kitForBlocks,
].join('\n');
