import { Image, type ImageSourcePropType, useWindowDimensions } from 'react-native';
import broken from '../../assets/images/kromies/broken.webp';
import offline from '../../assets/images/kromies/offline.webp';

const PICTURES = { broken, offline } satisfies Record<string, ImageSourcePropType>;

const TALLEST = 168;
const SHARE_OF_WINDOW = 0.25;
const WIDTH_PER_HEIGHT = 1.22;

/** `offline` is at a loss, `broken` sees stars. */
export type KromieName = keyof typeof PICTURES;

/** One of the Kromies as a still picture, for a screen reader decoration. It
 *  gets smaller on a phone on its side, so the words under it stay in view. */
export function KromiePicture({ name }: Readonly<{ name: KromieName }>) {
  const { height: tall } = useWindowDimensions();
  const height = Math.min(TALLEST, tall * SHARE_OF_WINDOW);
  return (
    <Image
      source={PICTURES[name]}
      resizeMode="contain"
      accessible={false}
      style={{ height, width: height * WIDTH_PER_HEIGHT }}
    />
  );
}
