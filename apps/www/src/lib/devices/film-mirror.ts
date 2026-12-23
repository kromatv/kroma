import {
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  type ShaderMaterial,
  SRGBColorSpace,
  type Texture,
  Uniform,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** What a television shows, drawn once more, small: for the floor and the air that its light
 *  falls on. */
export class FilmMirror {
  readonly shown: Uniform<Texture | null>;
  readonly #small = new WebGLRenderTarget(512, 288, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    depthBuffer: false,
    colorSpace: SRGBColorSpace,
  });
  readonly #room = new Scene();
  readonly #eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(picture: ShaderMaterial) {
    this.shown = new Uniform<Texture | null>(this.#small.texture);
    this.#room.add(new Mesh(new PlaneGeometry(2, 2), picture));
  }

  draw(renderer: WebGLRenderer): void {
    renderer.setRenderTarget(this.#small);
    renderer.render(this.#room, this.#eye);
    renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.#small.dispose();
  }
}
