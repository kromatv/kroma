import { posterColors } from '@kromatv/core';
import { type PreviewedTitle, usePreviewClip } from '@kromatv/ui';
import {
  colors,
  ease,
  FocusScroll,
  FrostSource,
  GlideView,
  Img,
  PreviewClip,
  styles,
  tintGradient,
  TopFade,
  Veil,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { FOCUS_REST } from '#tv/features/catalog/screen-style';
import { useClient } from '#tv/shared/navigation/router';

const VEIL_HORIZONTAL = `linear-gradient(90deg, ${colors.bg} 12%, transparent 68%)`;
const VEIL_VERTICAL = `linear-gradient(0deg, ${colors.bg} 4%, transparent 60%)`;
const VEIL = `${VEIL_VERTICAL}, ${VEIL_HORIZONTAL}`;
const FADE_FROM = 116;
const BACKDROP_POSITION = '50% 18%';
const SINK_MS = 360;

const s = styles({
  frame: { fill: true, overflow: 'hidden' },
  scroll: { fill: true },
  ground: { fill: true, bg: 'bg', pointerEvents: 'none' },
});

interface Artwork {
  id: string;
  src: string | null;
}

interface BackdropLayersProps extends Artwork {
  layered?: boolean;
}

function BackdropLayers({ id, src, layered }: Readonly<BackdropLayersProps>) {
  return (
    <>
      <Img
        src={src}
        background={tintGradient(posterColors(id))}
        position={BACKDROP_POSITION}
        fill
        layered={layered}
        opaque
      />
      <Veil ramp={VEIL} />
    </>
  );
}

interface BackdropClipProps {
  title: PreviewedTitle | null;
  away: boolean;
}

function BackdropClip({ title, away }: Readonly<BackdropClipProps>) {
  const { src, ...clip } = usePreviewClip(useClient(), title);
  return (
    <PreviewClip {...clip} src={away ? null : src}>
      <Veil ramp={VEIL} />
    </PreviewClip>
  );
}

interface DetailBackdropProps extends Artwork {
  clip: PreviewedTitle | null;
  scrolled: boolean;
  sinks: boolean;
  children: ReactNode;
}

function DetailBackdrop(props: Readonly<DetailBackdropProps>) {
  const { clip, scrolled, sinks, children, ...art } = props;
  return (
    <FrostSource
      src={art.src}
      position={BACKDROP_POSITION}
      veil={VEIL}
      style={s.frame}
      backdrop={<BackdropLayers {...art} layered />}
    >
      <BackdropClip title={clip} away={scrolled} />
      {sinks ? (
        <GlideView opacity={scrolled ? 1 : 0} ms={SINK_MS} easing={ease.out} style={s.ground} />
      ) : null}
      {children}
    </FrostSource>
  );
}

interface TvDetailFrameProps extends Artwork {
  /** What plays over the picture until the page is scrolled. */
  clip?: PreviewedTitle | null;
  /** The picture gives way to the plain ground once the page is scrolled. */
  sinks?: boolean;
  /** About how tall the first row is, in px. */
  opening?: number;
  contentStyle: StyleProp<ViewStyle>;
  /** The rows of the page, each in its `<FocusSlot>`. */
  children: ReactNode;
}

/** A title page's picture from edge to edge, and the rows that scroll over it under the focus. */
export function TvDetailFrame({
  clip = null,
  sinks = false,
  opening,
  contentStyle,
  children,
  ...art
}: Readonly<TvDetailFrameProps>) {
  const [scrolled, setScrolled] = useState(false);
  return (
    <DetailBackdrop {...art} clip={clip} scrolled={scrolled} sinks={sinks}>
      <TopFade
        style={s.scroll}
        inset={FADE_FROM}
        backdrop={sinks ? undefined : <BackdropLayers {...art} />}
        onScrolled={setScrolled}
      >
        <FocusScroll
          style={s.scroll}
          contentStyle={contentStyle}
          offsetFromStart={FOCUS_REST}
          opening={opening}
        >
          {children}
        </FocusScroll>
      </TopFade>
    </DetailBackdrop>
  );
}
