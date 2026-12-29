// `fill` stretches the box to a positioned parent.

import { Box, Img, type ImgProps, motion, styles } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { imageUrl } from '#web/shared/lib/connection/api';

export interface ImageProps extends Omit<ImgProps, 'fill' | 'style'> {
  style?: StyleProp<ViewStyle>;
  fill?: boolean;
}

const s = styles({
  box: { position: 'relative', overflow: 'hidden' },
  fill: { fill: true, overflow: 'hidden' },
});

export function Image({ style, fill = false, ...img }: Readonly<ImageProps>) {
  return (
    <Box style={[fill ? s.fill : s.box, style]}>
      <Img
        fill
        duration={motion.duration.base}
        {...img}
        src={img.src?.startsWith('/api/') ? imageUrl(img.src) : img.src}
      />
    </Box>
  );
}
