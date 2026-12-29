import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { type LayoutChangeEvent, type StyleProp, View, type ViewStyle } from 'react-native';
import { FRAME_MASKS, FrameMask } from '#ui/lib/mask/frame-mask.component';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import { CONTENT_MASKS, TopFadeBand } from '#ui/lib/mask/top-fade-band.component';

const FLEX: ViewStyle = { flex: 1, minHeight: 0 };

/** A page scroller's frame: once the `FocusScroll` or `VirtualGrid` inside it leaves its start, what scrolls up dissolves into `backdrop` (the screen's own layers, laid out against the frame's parent; the ground colour when omitted), hidden above `inset` and faded in below it. `masked` says the content fades itself through `ScrollMask`, so the band draws only where that cannot. */
export function TopFade({
  inset = 0,
  backdrop,
  masked = false,
  onScrolled,
  style,
  children,
}: Readonly<{
  inset?: number;
  backdrop?: ReactNode;
  masked?: boolean;
  /** Told whether the scroller has left its start, first and at each change. */
  onScrolled?: (scrolled: boolean) => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}>) {
  const [scrolled, setScrolled] = useState(false);
  const tell = useEffectEvent((now: boolean) => onScrolled?.(now));
  useEffect(() => tell(scrolled), [scrolled]);
  const selfMasked = masked && CONTENT_MASKS;
  const [top, setTop] = useState(0);
  return (
    <View style={style ?? FLEX} onLayout={(e: LayoutChangeEvent) => setTop(e.nativeEvent.layout.y)}>
      <ScrolledReport value={setScrolled}>
        {selfMasked ? (
          children
        ) : (
          <FrameMask inset={inset} active={scrolled}>
            {children}
          </FrameMask>
        )}
      </ScrolledReport>
      {FRAME_MASKS || selfMasked ? null : (
        <TopFadeBand inset={inset} active={scrolled} offset={top}>
          {backdrop}
        </TopFadeBand>
      )}
    </View>
  );
}
