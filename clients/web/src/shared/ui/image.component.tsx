// Web adapter over the kit's <Img>: a style sizes the box, the kit fills it
// and owns the fade, cross-fade, fallback and sanitising. `fill` stretches the
// box itself to a positioned parent.

import { Box, Img, type ImgProps, styles, useStyles } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { imageUrl } from '#web/shared/lib/connection/api';

export interface ImageProps extends Omit<ImgProps, 'fill' | 'style'> {
  style?: StyleProp<ViewStyle>;
  fill?: boolean;
}

const sDefinition = styles({
  box: { position: 'relative', overflow: 'hidden' },
  fill: { fill: true, overflow: 'hidden' },
});

export function Image({ style, fill = false, ...img }: Readonly<ImageProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={[fill ? s.fill : s.box, style]}>
      <Img fill {...img} src={img.src?.startsWith('/api/') ? imageUrl(img.src) : img.src} />
    </Box>
  );
}
