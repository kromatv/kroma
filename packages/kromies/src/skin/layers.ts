import { type BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

/** Layers of fur on a Kromie as large as a hand. */
export const THICK = 20;

const LAYERED = new WeakMap<BufferGeometry, Map<number, InstancedBufferGeometry>>();

/** The same body `count` times, one inside the other: the skin, then a slice through the
 *  fibres at each height. */
function slice(body: BufferGeometry, count: number): InstancedBufferGeometry {
  const layers = new InstancedBufferGeometry();
  layers.index = body.index;
  for (const [name, attribute] of Object.entries(body.attributes)) {
    layers.setAttribute(name, attribute);
  }
  const heights = Float32Array.from({ length: count }, (_, index) => index / (count - 1));
  layers.setAttribute('layer', new InstancedBufferAttribute(heights, 1));
  layers.instanceCount = count;
  return layers;
}

/** The layers of a body, made once for every Kromie that wears as many. */
export function layered(body: BufferGeometry, count: number): InstancedBufferGeometry {
  const made = LAYERED.get(body) ?? new Map<number, InstancedBufferGeometry>();
  const layers = made.get(count) ?? slice(body, count);
  LAYERED.set(body, made.set(count, layers));
  return layers;
}
