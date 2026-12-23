import { Texture, type WebGLRenderer } from 'three';
import { inItsColors } from '#site/lib/scene/in-its-colors';

/** How a picture is read. */
export interface Reading {
  /** `flipY` for a shape of three.js, `from-image` for one that comes from a glTF file. */
  from: ImageOrientation;
  /** What the graphics card is told of it, before it gets it. */
  finish: (picture: Texture) => void;
}

export interface PictureFile {
  address: string;
  reading: Reading;
}

const AS_SEEN: Reading = { from: 'flipY', finish: inItsColors };

async function pixelsOf({ address, reading }: PictureFile): Promise<ImageBitmap> {
  const answer = await fetch(address);
  if (!answer.ok) {
    throw new Error(`Could not load ${address}`);
  }
  return createImageBitmap(await answer.blob(), {
    imageOrientation: reading.from,
    premultiplyAlpha: 'none',
  });
}

/** The pictures of one scene. The browser decodes them beside the page, and forgets their pixels
 *  as soon as the graphics card has them. */
export class Pictures {
  readonly #renderer: WebGLRenderer;
  readonly #asked = new Map<string, Promise<Texture>>();
  readonly #together = new Map<readonly PictureFile[], Promise<Texture[]>>();
  readonly #there = new Map<string, Texture>();

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
  }

  /** A picture, which is fetched once. */
  ask(address: string, reading = AS_SEEN): Promise<Texture> {
    const asked = this.#asked.get(address) ?? this.#fetch({ address, reading });
    this.#asked.set(address, asked);
    return asked;
  }

  /** All of these at once. Give the same list every time. */
  askAll(files: readonly PictureFile[]): Promise<Texture[]> {
    const asked =
      this.#together.get(files) ??
      Promise.all(files.map(({ address, reading }) => this.ask(address, reading)));
    this.#together.set(files, asked);
    return asked;
  }

  /** The picture that came from this address, if it is there by now. */
  found(address: string): Texture | undefined {
    return this.#there.get(address);
  }

  /** Of the pictures at these addresses, gives back all but the `seen` ones. */
  keep(addresses: readonly string[], seen: readonly string[]): void {
    for (const address of addresses) {
      if (!seen.includes(address)) {
        this.#there.get(address)?.dispose();
        this.#there.delete(address);
        this.#asked.delete(address);
      }
    }
  }

  async #fetch(file: PictureFile): Promise<Texture> {
    const pixels = await pixelsOf(file);
    const picture = new Texture(pixels);
    picture.flipY = false;
    file.reading.finish(picture);
    picture.needsUpdate = true;
    this.#renderer.initTexture(picture);
    pixels.close();
    this.#there.set(file.address, picture);
    return picture;
  }
}

const OF_EACH = new WeakMap<WebGLRenderer, Pictures>();

/** The pictures of the scene that this renderer draws. */
export function picturesOf(renderer: WebGLRenderer): Pictures {
  const pictures = OF_EACH.get(renderer) ?? new Pictures(renderer);
  OF_EACH.set(renderer, pictures);
  return pictures;
}
