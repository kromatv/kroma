import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';

/** Soft boxes around what is polished: how large, where, their colour and how strong. */
const BOXES = [
  { wide: 9, tall: 1.6, at: [0, 7, 3], color: '#ffffff', strength: 9 },
  { wide: 1.2, tall: 8, at: [-8, 1, 3], color: '#bcd4ff', strength: 5 },
  { wide: 1.2, tall: 8, at: [8, 1, 3], color: '#ffe2c4', strength: 5 },
  { wide: 14, tall: 0.7, at: [0, -5, 5], color: '#ffffff', strength: 1.4 },
  { wide: 5, tall: 5, at: [0, 2, -8], color: '#8090ff', strength: 1.2 },
] as const;

function boxOf({ wide, tall, at, color, strength }: (typeof BOXES)[number]) {
  const material = new MeshBasicMaterial({
    color: new Color(color).multiplyScalar(strength),
    side: DoubleSide,
  });
  const box = new Mesh(new PlaneGeometry(wide, tall), material);
  box.position.fromArray(at);
  box.lookAt(0, 0, 0);
  return box;
}

/** What glass and metal reflect: the lamps of a photographer, and nothing else. */
export function studio(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.background = new Color('#020203');
  room.add(...BOXES.map(boxOf));
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  return texture;
}
