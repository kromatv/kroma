import { posterColors } from '@kromatv/core';
import {
  colors,
  FocusScroll,
  FocusSlot,
  FrostSource,
  Img,
  styles,
  tintGradient,
  TopFade,
  useStyles,
  Veil,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import {
  DetailHeader,
  type DetailHeaderProps,
} from '#tv/features/catalog/detail/detail-header.component';
import { FOCUS_REST } from '#tv/features/catalog/screen-style';

const VEIL_HORIZONTAL = `linear-gradient(90deg, ${colors.bg} 12%, transparent 68%)`;
const VEIL_VERTICAL = `linear-gradient(0deg, ${colors.bg} 4%, transparent 60%)`;
const VEIL = `${VEIL_VERTICAL}, ${VEIL_HORIZONTAL}`;
const FADE_FROM = 116;
const BACKDROP_POSITION = '50% 18%';

interface BackdropLayersProps {
  id: string;
  src: string | null;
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

interface TvDetailScaffoldProps extends DetailHeaderProps {
  id: string;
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
 */
export function TvDetailScaffold({
  id,
  backdrop,
  actions,
  children,
  ...header
}: Readonly<TvDetailScaffoldProps>) {
  const s = useStyles(sDefinition);
  const image = { id, src: backdrop };
  return (
    <FrostSource
      src={backdrop}
      position={BACKDROP_POSITION}
      veil={VEIL}
      style={s.frame}
      backdrop={<BackdropLayers {...image} layered />}
    >
      <TopFade style={s.scroll} inset={FADE_FROM} backdrop={<BackdropLayers {...image} />}>
        <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={FOCUS_REST}>
          <FocusSlot>
            <DetailHeader {...header} />
            {actions}
          </FocusSlot>
          {children}
        </FocusScroll>
      </TopFade>
    </FrostSource>
  );
}

const sDefinition = styles({
  frame: { fill: true, overflow: 'hidden' },
  scroll: { fill: true },
  content: { px: 64, pt: 244, pb: 64 },
});
