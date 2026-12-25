import { useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { colors } from '#ui/core/tokens';
import { StableMaskedView } from '#ui/lib/mask/stable-masked-view.component';
import { FadeOut } from './fade-ramps.component';
import { MASK_OPAQUE } from './ramp';
import { backdropStyle, bandStyle, FILL, type TopFadeBandProps } from './top-band';

/** Whether page content can mask itself here (see `ScrollMask`), so a screen that does needs no band. */
export { GPU_MASKS as CONTENT_MASKS } from '#ui/lib/mask/gpu-masks';

function BackdropBand(props: Readonly<TopFadeBandProps>) {
  const [height, setHeight] = useState(0);
  return (
    <View style={FILL} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 ? (
        <StableMaskedView
          style={bandStyle(props)}
          contentStyle={StyleSheet.absoluteFill}
          maskElement={<FadeOut id="top-fade" inset={props.inset} color={MASK_OPAQUE} />}
        >
          <View style={backdropStyle(height, props.offset ?? 0)}>{props.children}</View>
        </StableMaskedView>
      ) : null}
    </View>
  );
}

/** A copy of the backdrop over the top edge: while `active`, it hides scrolled content above `inset` and fades it back in over the next 80 px. `offset` is how far below the backdrop's origin the band's parent sits; no `children` fades to the ground colour. */
export function TopFadeBand(props: Readonly<TopFadeBandProps>) {
  if (props.children) {
    return <BackdropBand {...props} />;
  }
  return (
    <View style={bandStyle(props)}>
      <FadeOut id="top-fade" inset={props.inset} color={colors.bg} />
    </View>
  );
}
