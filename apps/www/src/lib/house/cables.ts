import { Group, Mesh, type ShaderMaterial, TubeGeometry } from 'three';
import { cableMaterial } from '#site/lib/house/cable';
import { Halos } from '#site/lib/house/halo';
import type { Spot } from '#site/lib/house/plan';
import type { Stream } from '#site/lib/house/stream';
import { wayTo } from '#site/lib/house/ways';

const THICK = 0.017;
const THIN = 0.016;
const GLOWING = 0.11;

type Cable = Mesh<TubeGeometry, ShaderMaterial>;

function onTheWall(stream: Stream): Cable {
  const way = wayTo(stream.screen);
  const long = way.getLength();
  const tube = new TubeGeometry(way, Math.ceil(28 * long), THICK, 8);
  return new Mesh(tube, cableMaterial(stream, { start: 0, long, as: 'cable' }));
}

function inTheAir(stream: Stream): Cable[] {
  const way = stream.path.curves.at(-1);
  if (stream.screen !== 'phone' || !way) {
    return [];
  }
  const long = way.getLength();
  const stretch = { start: stream.long - long, long };
  return [
    new Mesh(
      new TubeGeometry(way, 160, GLOWING, 16),
      cableMaterial(stream, { ...stretch, as: 'glow' }),
    ),
    new Mesh(
      new TubeGeometry(way, 160, THIN, 10),
      cableMaterial(stream, { ...stretch, as: 'thread' }),
    ),
  ];
}

/** The cable to every screen, the way through the air to the phone, and what goes along them. */
export class Cables extends Group {
  readonly #halos: Halos;
  readonly #cables: readonly (readonly [Stream, Cable])[];

  constructor(
    private readonly streams: readonly Stream[],
    lantern: Spot,
  ) {
    super();
    this.#halos = new Halos(streams, lantern);
    this.#cables = streams.flatMap((stream) =>
      [onTheWall(stream), ...inTheAir(stream)].map((cable) => [stream, cable] as const),
    );
    this.add(this.#halos, ...this.#cables.map(([, cable]) => cable));
  }

  /** Follows the streams, in a picture `tall` pixels high. */
  step(tall: number): void {
    this.#halos.step(this.streams, tall);
    for (const [{ travelled }, { material }] of this.#cables) {
      const { uTravelled } = material.uniforms;
      if (uTravelled) {
        uTravelled.value = travelled;
      }
    }
  }
}
