import { ExtrudeGeometry } from 'three';
import { type Outline, plateOf } from '#site/lib/devices/outline';

/** A flat thing with round corners and a soft edge, `thick` metres thick, in front of its own
 *  middle: its back is at 0. */
export function slabOf(outline: Outline, thick: number): ExtrudeGeometry {
  const edge = Math.min(0.3 * thick, 0.008);
  const inner = {
    wide: outline.wide - 2 * edge,
    tall: outline.tall - 2 * edge,
    round: Math.max(0.001, outline.round - edge),
  };
  const slab = new ExtrudeGeometry(plateOf(inner), {
    depth: thick - 2 * edge,
    bevelThickness: edge,
    bevelSize: edge,
    bevelSegments: 4,
    curveSegments: 10,
  });
  slab.translate(0, 0, edge);
  return slab;
}
