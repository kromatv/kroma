import { type ReactNode, useContext } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { GPU_MASKS, PAGE_MASKS } from '#ui/lib/mask/gpu-masks';
import { StableMaskedView } from '#ui/lib/mask/stable-masked-view.component';
import { type ScrollPosition, ScrollPositionContext } from '#ui/lib/scroll/scroll-position';
import { splitBoxLayers } from '#ui/lib/style/box-layers';
import { useMaskFrame } from './mask-frame.hook';
import { maskRoom } from './mask-room';
import { OnGround } from './on-ground';
import { ScrollCover, ScrollFade } from './scroll-ramps.component';

// Evas draws every rounded clip under a page-sized mask into a surface of its own on each frame of
// a scroll.
const COVERS = GPU_MASKS && !PAGE_MASKS;
const PROBE: ViewStyle = { position: 'absolute', top: 0, start: 0, width: 0, height: 0 };

interface ScrollMaskProps {
  inset: number;
  ground?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

type FadingProps = Readonly<Omit<ScrollMaskProps, 'ground'> & { position: ScrollPosition }>;

function Covered({ position, inset, style, children }: FadingProps) {
  const { probe, frame, onLayout } = useMaskFrame(position);
  return (
    <View style={style} onLayout={onLayout}>
      <View ref={probe} style={PROBE} pointerEvents="none" />
      {children}
      <ScrollCover inset={inset} offset={position.offset} frame={frame} />
    </View>
  );
}

function Masked({ position, inset, style, children }: FadingProps) {
  const { probe, frame, onLayout } = useMaskFrame(position);
  const { box, room, face } = maskRoom(splitBoxLayers(style));
  return (
    <StableMaskedView
      style={box}
      contentStyle={room}
      maskElement={<ScrollFade inset={inset} offset={position.offset} frame={frame} />}
      onLayout={onLayout}
    >
      <View style={face}>
        <View ref={probe} style={PROBE} pointerEvents="none" />
        {children}
      </View>
    </StableMaskedView>
  );
}

/** Content inside a page scroller that dissolves to transparent as it scrolls up past `inset` below the scroller's top edge, over the next 80 px: a real mask, so whatever is truly behind it shows. Android draws it unmasked. `ground` says nothing but the ground colour lies behind the content, so a platform where a page-sized mask is costly fades it under a cover of that colour instead, and so do the ends of the rows inside. */
export function ScrollMask({ inset, ground = false, style, children }: Readonly<ScrollMaskProps>) {
  const position = useContext(ScrollPositionContext);
  if (!GPU_MASKS || !position) {
    return (
      <OnGround value={ground}>
        <View style={style}>{children}</View>
      </OnGround>
    );
  }
  const Fading = COVERS && ground ? Covered : Masked;
  return (
    <OnGround value={ground}>
      <Fading position={position} inset={inset} style={style}>
        {children}
      </Fading>
    </OnGround>
  );
}
