import { useThree } from '@react-three/fiber';
import { use, useEffect, useState } from 'react';
import type { Texture } from 'three';
import { type PictureFile, picturesOf, type Reading } from '#site/lib/scene/pictures';

/** A picture for something in the scene. It holds the scene back until it is there. */
export function usePicture(address: string, reading?: Reading): Texture {
  const pictures = picturesOf(useThree(({ gl }) => gl));
  return use(pictures.ask(address, reading));
}

/** Several pictures at once. Give the same list every time. */
export function usePictures(files: readonly PictureFile[]): Texture[] {
  const pictures = picturesOf(useThree(({ gl }) => gl));
  return use(pictures.askAll(files));
}

/** Pictures of which one is on at a time. Only it, the one before and the next are held. It gives
 *  the one that is on, or nothing while that is on its way. */
export function useSlides(addresses: readonly string[], on: number): () => Texture | undefined {
  const pictures = picturesOf(useThree(({ gl }) => gl));
  const addressOf = (index: number) => {
    const at = (index + addresses.length) % addresses.length;
    return addresses.slice(at, at + 1).join('');
  };
  const [before, shown, next] = [addressOf(on - 1), addressOf(on), addressOf(on + 1)];
  const [first] = useState(() => pictures.ask(shown));
  use(first);
  useEffect(() => {
    let isOver = false;
    const turn = async () => {
      await pictures.ask(shown);
      if (!isOver) {
        pictures.keep(addresses, [before, shown, next]);
        await pictures.ask(next);
      }
    };
    turn().catch(() => undefined);
    return () => {
      isOver = true;
    };
  }, [pictures, addresses, before, shown, next]);
  return () => pictures.found(shown);
}
