import { type BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

/** The same body `count` times, one inside the other: the skin, then a slice through the
 *  fibres at each height. */
export function layered(body: BufferGeometry, count: number): InstancedBufferGeometry {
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
