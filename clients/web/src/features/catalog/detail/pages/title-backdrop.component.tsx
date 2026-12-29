import { posterColors, sizedImageUrl } from '@kromatv/core';
import { useWindowDimensions } from 'react-native';
import { Image } from '#web/shared/ui';

interface TitleBackdropProps {
  /** Tints what stands in for the picture. */
  id: string;
  src: string | null;
  onLoad?: () => void;
}

/** The picture a title's page opens on, from edge to edge of what it stands in. */
export function TitleBackdrop({ id, src, onLoad }: Readonly<TitleBackdropProps>) {
  const { width } = useWindowDimensions();
  return (
    <Image
      src={sizedImageUrl(src, width)}
      fit="cover"
      background={`linear-gradient(135deg, ${posterColors(id).join(', ')})`}
      onLoad={onLoad}
      fill
      priority
    />
  );
}
