import { SRGBColorSpace, type Texture } from 'three';

/** Says that a texture is a picture, seen in its own colours and also from the side. */
export function inItsColors(texture: Texture): void {
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
}
