import { type ReactNode, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors } from '#ui/core/tokens';
import { StableMaskedView } from '#ui/lib/mask/stable-masked-view.component';
import { FadeOut } from './fade-ramps.component';
import { MASK_OPAQUE, RAMP } from './ramp';

const FILL: ViewStyle = {
  position: 'absolute',
  top: 0,
  end: 0,
  bottom: 0,
  start: 0,
  pointerEvents: 'none',
};

interface TopFadeBandProps {
  inset: number;
  active: boolean;
  offset?: number;
  children?: ReactNode;
}

/** Whether page content can mask itself here (see `ScrollMask`), so a screen that does needs no band. */
export { GPU_MASKS as CONTENT_MASKS } from '#ui/lib/mask/gpu-masks';

const bandStyle = ({ inset, active }: Pick<TopFadeBandProps, 'inset' | 'active'>): ViewStyle => ({
  position: 'absolute',
  top: 0,
  start: 0,
  end: 0,
  height: inset + RAMP,
  overflow: 'hidden',
  pointerEvents: 'none',
  opacity: active ? 1 : 0,
});

function BackdropBand({ inset, active, offset = 0, children }: Readonly<TopFadeBandProps>) {
  const [height, setHeight] = useState(0);
  const backdrop: ViewStyle = {
    position: 'absolute',
    top: -offset,
    start: 0,
    end: 0,
    height: height + offset,
    backgroundColor: colors.bg,
  };
  return (
    <View style={FILL} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
      {height > 0 ? (
        <StableMaskedView
          style={bandStyle({ inset, active })}
          contentStyle={StyleSheet.absoluteFill}
          maskElement={<FadeOut id="top-fade" inset={inset} color={MASK_OPAQUE} />}
        >
          <View style={backdrop}>{children}</View>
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
