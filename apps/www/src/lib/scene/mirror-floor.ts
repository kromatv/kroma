import {
  type Camera,
  DepthTexture,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  type Scene,
  ShaderMaterial,
  Uniform,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FLOOR_FRAGMENT, FLOOR_VERTEX } from '#site/lib/scene/mirror-floor.glsl';

/** Of the picture itself, in pixels for one. What is seen in the floor is soft anyway. */
const SHARPNESS = 0.5;

const EYE = new Vector3();
const AHEAD = new Vector3();

export interface MirrorFloorSize {
  /** Metres. It melts into the page before its edges. */
  wide: number;
  deep: number;
}

/** A black polished floor at the height 0, in which all that stands on it is seen again: sharp
 *  where it touches the floor, and softer the further from it. The scene is drawn once more for
 *  it, at every second picture: nobody sees that in something this soft. */
export class MirrorFloor extends Mesh<PlaneGeometry, ShaderMaterial> {
  readonly #seen = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    depthTexture: new DepthTexture(1, 1),
  });
  readonly #below = new PerspectiveCamera();
  readonly #through = new Matrix4();
  readonly #lens = new Vector3();
  readonly #size = new Vector2();
  #isDue = false;

  constructor({ wide, deep }: MirrorFloorSize) {
    super(new PlaneGeometry(wide, deep));
    this.rotation.x = -Math.PI / 2;
    this.renderOrder = -1;
    this.material = new ShaderMaterial({
      vertexShader: FLOOR_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      uniforms: {
        uSeen: new Uniform(this.#seen.texture),
        uDeep: new Uniform(this.#seen.depthTexture),
        uThrough: new Uniform(this.#through),
        uLens: new Uniform(this.#lens),
        uSize: new Uniform(this.#size),
      },
    });
  }

  override onBeforeRender = (renderer: WebGLRenderer, scene: Scene, camera: Camera): void => {
    if (!(camera instanceof PerspectiveCamera)) {
      return;
    }
    this.#isDue = this.#fit(renderer) || !this.#isDue;
    if (this.#isDue) {
      this.#lookUp(camera);
      this.#draw(renderer, scene);
    }
  };

  dispose(): void {
    this.#seen.depthTexture?.dispose();
    this.#seen.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  #lookUp(camera: PerspectiveCamera): void {
    const below = this.#below;
    camera.getWorldPosition(EYE);
    camera.getWorldDirection(AHEAD).add(EYE);
    below.position.set(EYE.x, -EYE.y, EYE.z);
    below.lookAt(AHEAD.x, -AHEAD.y, AHEAD.z);
    below.updateMatrixWorld();
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.#through.multiplyMatrices(below.projectionMatrix, below.matrixWorldInverse);
    this.#lens.set(camera.near, camera.far, camera.projectionMatrix.elements[5] ?? 1);
  }

  /** Whether the size of the picture is another than before. */
  #fit(renderer: WebGLRenderer): boolean {
    renderer.getDrawingBufferSize(this.#size).multiplyScalar(SHARPNESS).ceil();
    const isNew = this.#seen.width !== this.#size.x || this.#seen.height !== this.#size.y;
    this.#seen.setSize(this.#size.x, this.#size.y);
    return isNew;
  }

  #draw(renderer: WebGLRenderer, scene: Scene): void {
    const before = renderer.getRenderTarget();
    this.visible = false;
    renderer.setRenderTarget(this.#seen);
    renderer.clear();
    renderer.render(scene, this.#below);
    renderer.setRenderTarget(before);
    this.visible = true;
  }
}
