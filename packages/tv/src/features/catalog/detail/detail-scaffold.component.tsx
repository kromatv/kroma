import { posterColors } from '@kromatv/core';
import { type PreviewedTitle, usePreviewClip } from '@kromatv/ui';
import {
  colors,
  FocusScroll,
  FocusSlot,
  FrostSource,
  Img,
  PreviewClip,
  styles,
  tintGradient,
  TopFade,
  Veil,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import {
  DetailHeader,
  type DetailHeaderProps,
} from '#tv/features/catalog/detail/detail-header.component';
import { FOCUS_REST } from '#tv/features/catalog/screen-style';
import { useClient } from '#tv/shared/navigation/router';

const VEIL_HORIZONTAL = `linear-gradient(90deg, ${colors.bg} 12%, transparent 68%)`;
const VEIL_VERTICAL = `linear-gradient(0deg, ${colors.bg} 4%, transparent 60%)`;
const VEIL = `${VEIL_VERTICAL}, ${VEIL_HORIZONTAL}`;
const FADE_FROM = 116;
const BACKDROP_POSITION = '50% 18%';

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
  children: ReactNode;
}

function DetailBackdrop({ clip, scrolled, children, ...art }: Readonly<DetailBackdropProps>) {
  return (
    <FrostSource
      src={art.src}
      position={BACKDROP_POSITION}
      veil={VEIL}
      style={s.frame}
      backdrop={<BackdropLayers {...art} layered />}
    >
      <BackdropClip title={clip} away={scrolled} />
      {children}
    </FrostSource>
  );
}

interface TvDetailScaffoldProps extends DetailHeaderProps {
  id: string;
  clip?: PreviewedTitle | null;
  backdrop: string | null;
  actions: ReactNode;
  children: ReactNode;
}

/**
 * Shared chrome for the Film / Série detail screens: full-bleed backdrop,
 * veil, the overline + title + meta row + synopsis header, and the
 * persistent top nav.
 *
 * `actions` is a prop rather than the first of `children` because the header
 * and its buttons must scroll as one row: a row of their own would let the
 * scroller align on the buttons and push the title off screen.
 *
 * `clip` plays over the backdrop until the page is scrolled.
 */
export function TvDetailScaffold({
  id,
  clip = null,
  backdrop,
  actions,
  children,
  ...header
}: Readonly<TvDetailScaffoldProps>) {
  const [scrolled, setScrolled] = useState(false);
  const art = { id, src: backdrop };
  return (
    <DetailBackdrop {...art} clip={clip} scrolled={scrolled}>
      <TopFade
        style={s.scroll}
        inset={FADE_FROM}
        backdrop={<BackdropLayers {...art} />}
        onScrolled={setScrolled}
      >
        <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={FOCUS_REST}>
          <FocusSlot>
            <DetailHeader {...header} />
            {actions}
          </FocusSlot>
          {children}
        </FocusScroll>
      </TopFade>
    </DetailBackdrop>
  );
}

const s = styles({
  frame: { fill: true, overflow: 'hidden' },
  scroll: { fill: true },
  content: { px: 64, pt: 244, pb: 64 },
});
