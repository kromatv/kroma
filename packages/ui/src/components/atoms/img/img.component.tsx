import { activeTheme, radiusValue, sharedStyle, styles, useStyleScope } from '#ui/core';
import { type ReactNode, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import type { CornerValue } from '#ui/core/tokens';
import type { Radius } from '#ui/core/tokens/layout';
import { useArtLayers } from '#ui/lib/image/art-layers.hook';
import { gradient } from '#ui/lib/style/css';
import { safeImageUrl } from '#ui/lib/image/safe-image-url';
import { useCrossFade } from './use-cross-fade.hook';

export interface ImgProps {
  /** Already-sized artwork URL. This component never rewrites it. */
  src: string | null;
  /** Accessibility text. Empty (the default) marks the artwork decorative. */
  alt?: string;
  /** Applies to both the load-in fade and the cross-fade on `src` change. */
  duration?: number;
  /** Defaults to `cover`. */
  fit?: 'cover' | 'contain';
  /** CSS object-position, e.g. `'50% 28%'` (heroes favour the upper third) or `'left bottom'` for
   *  a `contain` logo. No effect when the art and the box have the same proportions, which is why
   *  rail tiles leave it at the default. */
  position?: string;
  /** CSS background painted behind the art: the instant-visible fallback fill
   *  shown while loading and on error. */
  background?: string;
  /** Corner, by token name or in px; the container clips the art to it. */
  radius?: CornerValue;
  /** Stretch to fill a positioned parent (absolute, inset 0). */
  fill?: boolean;
  /** Drawn under the art while it loads (a blur hash, a glyph). */
  placeholder?: ReactNode;
  /** Drawn when there is no `src` or it failed (initials, a fallback glyph),
   *  so the surface degrades to something said rather than to blank. */
  fallback?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Mark this the above-the-fold LCP art: load it eagerly at high priority
   *  instead of lazily. Web only, and at most one image per screen. */
  priority?: boolean;
  /**
   * Skip holding the previous image underneath while the next one loads; just
   * fade the new one in over the background: a full-screen backdrop that swaps
   * on every focus settle would otherwise recomposite two full-size layers for
   * the length of the fade. On by default for `contain`, whose art does not
   * cover the one beneath it.
   */
  noCrossFade?: boolean;
  /** Browser targets: keep the picture on a compositor layer of its own, so
   *  full-screen art is handed to the GPU instead of rasterized on the CPU. */
  layered?: boolean;
  /** The art covers its whole box with no transparency (a poster, a backdrop):
   *  `background` stops drawing once the art has faded in, and stays off while a
   *  cross-fade holds that art under the next one. */
  opaque?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}

export const IMG_FADE_MS = 400;

const s = styles({ clip: { overflow: 'hidden' }, fill: { fill: true } });

const holdsPrevious = ({ fit, noCrossFade = fit === 'contain' }: Readonly<ImgProps>) =>
  !noCrossFade;

const shownAs = ({
  alt = '',
  fit = 'cover',
  position = '50% 50%',
  priority = false,
  layered = false,
}: Readonly<ImgProps>) => ({ alt, fit, position, priority, layered });

const layer = (key: string, style: StyleProp<ViewStyle>, content: ReactNode) =>
  content == null ? null : (
    <View key={key} style={style}>
      {content}
    </View>
  );

function useCorner(corner: CornerValue | undefined) {
  const { theme } = useStyleScope();
  return corner === undefined ? undefined : radiusValue(corner, undefined, activeTheme(theme));
}

function useFade(props: Readonly<ImgProps>, src: string | null) {
  const { duration = IMG_FADE_MS, placeholder } = props;
  const fade = useCrossFade(src, duration, {
    crossFade: holdsPrevious(props),
    watched: placeholder != null,
  });
  const failed = src === null || fade.errored;
  return { ...fade, duration, failed, waiting: !failed && !fade.loaded };
}

function useCovered(props: Readonly<ImgProps>, src: string | null) {
  const { background, opaque } = props;
  const [covered, setCovered] = useState<string | null>(null);
  return {
    covers: covered !== null && (covered === src || holdsPrevious(props)),
    onCovered: opaque && background !== undefined ? setCovered : undefined,
  };
}

function useSurface({ fill, style }: Readonly<ImgProps>, radius?: Radius, background?: string) {
  const scope = useStyleScope();
  return [
    fill ? s.fill : null,
    s.clip,
    radius === undefined ? null : sharedStyle(`img:radius:${radius}`, { radius }, scope),
    background === undefined
      ? null
      : sharedStyle(`img:bg:${background}`, gradient(background), scope),
    style,
  ];
}

/** The artwork surface, with a built-in fade-in and a cross-fade on `src` change.
 *  `background` shows instantly as the fallback, so the surface is never blank. */
function Img(props: Readonly<ImgProps>) {
  const { placeholder, fallback, background, onLoad, onError } = props;
  const src = safeImageUrl(props.src);
  const { failed, waiting, markErrored, ...fade } = useFade(props, src);
  const { covers, onCovered } = useCovered(props, src);
  const radius = useCorner(props.radius);
  const surface = useSurface(props, radius, covers && !failed ? undefined : background);
  const handleError = () => {
    markErrored();
    onError?.();
  };
  const input = { ...shownAs(props), ...fade, src, radius, onCovered, onLoad };
  const art = useArtLayers({ ...input, onError: handleError });

  return art.surface(
    surface,
    <>
      {layer('placeholder', s.fill, waiting ? placeholder : null)}
      {art.layers}
      {layer('fallback', s.fill, failed ? fallback : null)}
    </>,
  );
}

export { Img };
