import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { type ImageBackend, type ImageBackendProps, reactNativeImage } from './image-backend.hook';

const DOWNSCALE = Platform.OS !== 'ios';

const positionOf = ({ x, y }: { x: number; y: number }) =>
  ({ left: `${x * 100}%`, top: `${y * 100}%` }) as const;

const isInline = (uri: string) => uri.startsWith('data:');

const kept = ({
  uri,
  fit,
  focal,
  style,
  fadeMs,
  accessibilityLabel,
  onLoad,
  onError,
}: Readonly<ImageBackendProps>) => (
  <Image
    source={{ uri }}
    contentFit={fit === 'stretch' ? 'fill' : fit}
    contentPosition={focal && positionOf(focal)}
    transition={fadeMs}
    cachePolicy="memory-disk"
    allowDownscaling={DOWNSCALE}
    recyclingKey={uri}
    style={style}
    accessibilityLabel={accessibilityLabel}
    onLoad={(e) => onLoad?.({ width: e.source.width, height: e.source.height })}
    onError={onError}
  />
);

/** <Img>'s decoder on the Expo targets. Adds the memory + disk cache and the
 *  list recycling React Native's own <Image> lacks, so a rail does not
 *  re-download and re-decode every poster on every navigation. */
export const expoImageBackend: ImageBackend = {
  fades: true,
  places: true,
  prefetch: (uri) => Image.prefetch(uri, 'memory-disk').catch(() => false),
  // On the TVs expo-image reads a file or an address, and no picture written in its own address.
  render: (props) => (isInline(props.uri) ? reactNativeImage.render(props) : kept(props)),
};
