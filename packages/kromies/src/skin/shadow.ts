import { DataTexture, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

const SIDE = 64;
const OFF_THE_GROUND = 0.0015;

const PLANE = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

let texture: DataTexture | null = null;

function darkness(index: number): number {
  const x = ((index % SIDE) + 0.5) / (SIDE / 2) - 1;
  const y = (Math.floor(index / SIDE) + 0.5) / (SIDE / 2) - 1;
  const inside = Math.max(0, 1 - Math.hypot(x, y));
  return Math.round(255 * inside * inside * (3 - 2 * inside));
}

function soft(): DataTexture {
  if (!texture) {
    const pixels = Uint8Array.from({ length: 4 * SIDE * SIDE }, (_, index) =>
      index % 4 === 3 ? darkness(Math.floor(index / 4)) : 0,
    );
    texture = new DataTexture(pixels, SIDE, SIDE);
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
  }
  return texture;
}

/** A soft round shadow on the ground, `wide` and `deep` metres from its middle. */
export class Shadow extends Mesh<PlaneGeometry, MeshBasicMaterial> {
  constructor(wide: number, deep: number) {
    super(PLANE, new MeshBasicMaterial({ map: soft(), transparent: true, depthWrite: false }));
    this.scale.set(wide, 1, deep);
    this.position.y = OFF_THE_GROUND;
    this.renderOrder = -1;
  }
}
