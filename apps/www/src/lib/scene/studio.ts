import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

/** A soft box around what is polished. It looks at the middle of the stage. */
export interface Box {
  /** Metres. */
  wide: number;
  tall: number;
  at: readonly [x: number, y: number, z: number];
  color: string;
  strength: number;
  /** Radians, around where it looks. Defaults to 0. */
  turn?: number;
}

/** The lamps of a photographer, and last the window that a screen turned to the reader reflects. */
export const BOXES: readonly Box[] = [
  { wide: 9, tall: 1.6, at: [0, 7, 3], color: '#ffffff', strength: 9 },
  { wide: 3, tall: 8, at: [-8, 1, 2], color: '#bcd4ff', strength: 5 },
  { wide: 3, tall: 8, at: [8, 1, 2], color: '#ffe2c4', strength: 5 },
  { wide: 14, tall: 0.7, at: [0, -5, 5], color: '#ffffff', strength: 1.4 },
  { wide: 5, tall: 5, at: [0, 2, -8], color: '#cfd3e2', strength: 0.8 },
  { wide: 3.2, tall: 6, at: [-3.6, 3.6, 8.6], color: '#dfe6ff', strength: 1.8, turn: -0.42 },
];

function boxOf({ wide, tall, at, color, strength, turn = 0 }: Box) {
  const material = new MeshBasicMaterial({
    color: new Color(color).multiplyScalar(strength),
    side: DoubleSide,
  });
  const box = new Mesh(new PlaneGeometry(wide, tall), material);
  box.position.fromArray(at);
  box.lookAt(0, 0, 0);
  box.rotateZ(turn);
  return box;
}

/** What glass and metal reflect: the lamps of a photographer, and nothing else. */
export function studio(renderer: WebGLRenderer): WebGLRenderTarget {
  const room = new Scene();
  room.background = new Color('#020203');
  room.add(...BOXES.map(boxOf));
  const generator = new PMREMGenerator(renderer);
  const seen = generator.fromScene(room, 0.02);
  generator.dispose();
  return seen;
}
