import {
  type AmbientRect,
  type AmbientState,
  ambientPicture,
  type LinearRgb,
  sameRect,
  WHOLE_FRAME,
} from '@kromatv/core';
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AmbientGlowProps } from './ambient-glow-types';
import { type GlowBand, type GlowScene, glowScene } from './glow-bands';
import { type GlowLayout, glowLayout, paintGlow } from './glow-paint';
import { watchStageVideo } from './watch.web';

const FRAME_MS = 50;
const PROBE_MS = 1000;

const LAYER: CSSProperties = {
  position: 'absolute',
  left: 0,
  top: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  transition: 'opacity 600ms ease',
};

interface LaidBand {
  band: GlowBand;
  layout: GlowLayout;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

type Canvases = Map<GlowBand['edge'], HTMLCanvasElement>;

const share = (part: number, whole: number) => `${(part / (whole || 1)) * 100}%`;

function bandStyle(band: GlowBand, stage: GlowScene['stage']): CSSProperties {
  return {
    position: 'absolute',
    display: 'block',
    left: share(band.box.left, stage.width),
    top: share(band.box.top, stage.height),
    width: share(band.box.width, stage.width),
    height: share(band.box.height, stage.height),
  };
}

const holdCanvas =
  (canvases: RefObject<Canvases>, edge: GlowBand['edge']) => (node: HTMLCanvasElement | null) => {
    if (node) {
      canvases.current.set(edge, node);
    }
    return () => {
      canvases.current.delete(edge);
    };
  };

function lay(scene: GlowScene): LaidBand[] {
  return scene.bands.map((band) => {
    const layout = glowLayout(band, scene.picture);
    return { band, layout, pixels: new Uint8ClampedArray(layout.columns * layout.rows * 4) };
  });
}

function paint(bands: readonly LaidBand[], colors: readonly LinearRgb[], canvases: Canvases) {
  for (const { band, layout, pixels } of bands) {
    const context = canvases.get(band.edge)?.getContext('2d', { alpha: false });
    if (context) {
      paintGlow(layout, colors, pixels);
      context.putImageData(new ImageData(pixels, layout.columns, layout.rows), 0, 0);
    }
  }
}

function useGlowBands(props: Readonly<AmbientGlowProps>, picture: AmbientRect) {
  const { stage, aspect } = props;
  const scene = useMemo(() => glowScene(stage, aspect, picture), [stage, aspect, picture]);
  return { scene, bands: useMemo(() => lay(scene), [scene]) };
}

interface Feed {
  everyMs: () => number;
  onState: (state: AmbientState) => void;
}

function useStageFeed(
  host: RefObject<HTMLDivElement | null>,
  props: Readonly<AmbientGlowProps>,
  feed: Feed,
) {
  const { mode = 'off', hidden = false } = props;
  const everyMs = useEffectEvent(feed.everyMs);
  const onState = useEffectEvent(feed.onState);
  useEffect(() => {
    const stage = host.current?.parentElement;
    if (mode === 'off' || hidden || !stage) {
      return undefined;
    }
    return watchStageVideo(stage, {
      intensity: mode,
      everyMs: () => everyMs(),
      onState: (state) => onState(state),
    });
  }, [host, mode, hidden]);
}

function useAmbientGlow(props: Readonly<AmbientGlowProps>) {
  const host = useRef<HTMLDivElement>(null);
  const canvases = useRef<Canvases>(new Map());
  const [picture, setPicture] = useState<AmbientRect>(WHOLE_FRAME);
  const [lit, setLit] = useState(false);
  const { scene, bands } = useGlowBands(props, picture);
  useStageFeed(host, props, {
    everyMs: () => (bands.length > 0 ? FRAME_MS : PROBE_MS),
    onState: (state) => {
      const settled = ambientPicture(state);
      if (!sameRect(settled, picture)) {
        setPicture(settled);
      }
      paint(bands, state.colors, canvases.current);
      setLit(true);
    },
  });
  return { host, canvases, scene, bands, shown: lit && !props.hidden && bands.length > 0 };
}

/**
 * The light around a picture that does not fill its stage, taken from the
 * picture's own edges the way lights behind a television take it. It reads the
 * stage's `<video>` small, up to 20 frames a second while there is room to light
 * and once a second otherwise, to notice bars burned into a film.
 */
export function AmbientGlow(props: Readonly<AmbientGlowProps>) {
  const { host, canvases, scene, bands, shown } = useAmbientGlow(props);
  if ((props.mode ?? 'off') === 'off') {
    return null;
  }
  return (
    <div ref={host} style={{ ...LAYER, opacity: shown ? 1 : 0 }}>
      {bands.map(({ band, layout }) => (
        <canvas
          key={band.edge}
          ref={holdCanvas(canvases, band.edge)}
          width={layout.columns}
          height={layout.rows}
          style={bandStyle(band, scene.stage)}
        />
      ))}
    </div>
  );
}
