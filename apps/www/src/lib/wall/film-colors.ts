import { CanvasTexture, SRGBColorSpace } from 'three';

const WIDE = 16;
const TALL = 9;

/** Seconds between two looks at the film. */
const EVERY = 1 / 20;

/** How much of the new picture each look brings, so that a cut does not flash. */
const SHARE = 0.16;

/** The colours of a film, too coarse to see a picture in them: what its light is made of. */
export class FilmColors {
  readonly texture: CanvasTexture;
  readonly #pen: CanvasRenderingContext2D | null;
  #since = EVERY;

  constructor(private readonly film: HTMLVideoElement) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDE;
    canvas.height = TALL;
    this.#pen = canvas.getContext('2d');
    this.texture = new CanvasTexture(canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
  }

  step(seconds: number): void {
    this.#since += seconds;
    if (this.#since < EVERY || this.film.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return;
    }
    this.#since = 0;
    if (this.#pen) {
      this.#pen.globalAlpha = SHARE;
      this.#pen.drawImage(this.film, 0, 0, WIDE, TALL);
      this.texture.needsUpdate = true;
    }
  }
}
