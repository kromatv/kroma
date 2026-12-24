import { Group, type Material, Mesh, type Object3D, type Texture } from 'three';
import { byTheBench } from '#site/lib/house/bench';
import { Cables } from '#site/lib/house/cables';
import { Films } from '#site/lib/house/films';
import { BENCH, LANTERN } from '#site/lib/house/plan';
import { RoomLight, type Sheets } from '#site/lib/house/room-light';
import { lampMaterial, nightMaterial, posterMaterial } from '#site/lib/house/shine';
import { TelevisionAtHome } from '#site/lib/house/television-at-home';
import type { Stream } from '#site/lib/house/stream';
import { streamsOf } from '#site/lib/house/streams';
import type { Shape } from '#site/lib/house/view';

export interface HouseTextures extends Sheets {
  posters: Texture;
  films: Texture;
}

const OUTSIDE = new Set(['away', 'lantern']);

function painted(part: Object3D, material: Material | undefined): Object3D {
  const copy = part.clone();
  copy.traverse((node) => {
    if (node instanceof Mesh && material) {
      node.material = material;
    }
  });
  return copy;
}

/** The house, cut open, with everything in it that changes: the light, the films and what goes
 *  through the cables. */
export class HouseModel extends Group {
  readonly #streams: readonly Stream[];
  readonly #cables: Cables;
  readonly #room: RoomLight;
  readonly #films: Films;
  readonly #television = new TelevisionAtHome();

  constructor(parts: readonly Object3D[], textures: HouseTextures, shape: Shape) {
    super();
    this.#streams = streamsOf(shape);
    const lantern = byTheBench(LANTERN, shape);
    this.#cables = new Cables(this.#streams, lantern);
    this.#room = new RoomLight(textures, this.#streams, lantern);
    this.#films = new Films(textures.films);
    const materials: Record<string, Material> = {
      house: this.#room,
      away: this.#room,
      lamps: lampMaterial(),
      lantern: lampMaterial(),
      posters: posterMaterial(textures.posters),
      tv: this.#films,
      night: nightMaterial(),
    };
    const outside = new Group();
    outside.position.fromArray(BENCH[shape]);
    for (const part of parts) {
      const place = OUTSIDE.has(part.name) ? outside : this;
      place.add(painted(part, materials[part.name]));
    }
    this.add(outside, this.#cables, this.#television);
  }

  /** Goes on, in a picture `tall` pixels high. */
  step(seconds: number, tall: number): void {
    for (const stream of this.#streams) {
      stream.step(seconds);
    }
    this.#films.step(seconds);
    this.#room.step(this.#films.light);
    this.#television.step(this.#films.light);
    this.#cables.step(tall);
  }
}
