import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ColorToken } from '@kromatv/ui/tokens';
import type { ReactNode } from 'react';
import { type LayoutChangeEvent, ScrollView } from 'react-native';
import type { StoryWidth } from '../story/story';
import { type Size, shrunkTo, stageWidth } from '../story/viewport';
import { useMeasuredSize } from './measured-size.hook';
import { StageCaption } from './stage-caption.component';

interface StageCardProps {
  surface: ColorToken;
  pad: number;
  inset: number;
  width?: StoryWidth;
  area: Size;
  onLayout: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}

/** The stage with no device around it: a card the component sits on. */
function StageCard(props: Readonly<StageCardProps>) {
  const { surface, pad, inset, width, area, onLayout, children } = props;
  const s = useStyles(sDefinition);
  const room = area.width ? area.width - (inset + pad) * 2 : 0;
  return (
    <ScrollView
      style={s.scroll}
      contentContainerStyle={[s.stageArea, { padding: Math.round(inset * 0.75) }]}
    >
      <Box
        bg={surface}
        radius="xl"
        p={inset + pad}
        align="flex-start"
        style={s.stage}
        onLayout={onLayout}
      >
        <Staged width={width} room={room}>
          {children}
        </Staged>
      </Box>
    </ScrollView>
  );
}

interface StagedProps {
  width?: StoryWidth;
  room: number;
  children: ReactNode;
}

function Staged({ width, room, children }: Readonly<StagedProps>) {
  const s = useStyles(sDefinition);
  const stage = stageWidth(width, room);
  if (stage.width === undefined) {
    return <Fit room={room}>{children}</Fit>;
  }
  const sized = <Box w={stage.width}>{children}</Box>;
  if (!stage.scroll) {
    return sized;
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator style={s.scrollX}>
      {sized}
    </ScrollView>
  );
}

// Must not be used on a component that measures itself: react-native-web's
// `onLayout` is `getBoundingClientRect`, which is post-transform, so inside a
// `scale(0.8)` it reads 0.8 of its real width while its children lay out
// against the full one. Those stories declare `width`.
function Fit({ room, children }: Readonly<Omit<StagedProps, 'width'>>) {
  const s = useStyles(sDefinition);
  const [natural, measure] = useMeasuredSize();
  const shrunk = shrunkTo(natural, room);
  const transform = shrunk && { transform: [{ scale: shrunk.scale }], transformOrigin: '0 0' };
  return (
    <Box gap={10} align="flex-start">
      {shrunk ? <StageCaption parts={captionOf(natural, shrunk.scale)} /> : null}
      <Box w={shrunk?.width} h={shrunk?.height} style={s.scaledBox}>
        {/* Measured here, transformed one level in: measuring the transformed
            node loops. Unstretched so it reports the natural width. */}
        <Box onLayout={measure} style={s.measure}>
          <Box style={transform}>{children}</Box>
        </Box>
      </Box>
    </Box>
  );
}

function captionOf({ width, height }: Size, scale: number): string[] {
  return ['Fit', `${Math.round(width)} × ${Math.round(height)}`, `${Math.round(scale * 100)}%`];
}

const sDefinition = styles({
  scroll: { flex: true },
  // `self: stretch` so the scroller takes the stage's width and scrolls within
  // it; hugging its content it would grow and overflow the card.
  scrollX: { grow: 0, shrink: 1, self: 'stretch' },
  stageArea: { align: 'stretch' },
  stage: { border: 'borderStrong', minH: 220, self: 'stretch' },
  scaledBox: { overflow: 'visible' },
  measure: { self: 'flex-start' },
});

export { StageCard };
