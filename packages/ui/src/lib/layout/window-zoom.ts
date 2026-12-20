import { createContext, use } from 'react';
import { Dimensions, type ScaledSize } from 'react-native';

interface WindowMetrics {
  window: ScaledSize;
  screen: ScaledSize;
}

type MetricsListener = (metrics: WindowMetrics) => void;

interface DimensionsSource {
  get(dim: 'window' | 'screen'): ScaledSize;
  addEventListener(type: 'change', handler: MetricsListener): { remove(): void };
  removeEventListener?: (type: 'change', handler: MetricsListener) => void;
}

function shrinker(by: number): (size: ScaledSize) => ScaledSize {
  const shrunk = new WeakMap<ScaledSize, ScaledSize>();
  return (size) => {
    const known = shrunk.get(size);
    if (known) {
      return known;
    }
    const small = { ...size, width: size.width / by, height: size.height / by };
    shrunk.set(size, small);
    return small;
  };
}

function relayer(shrink: (size: ScaledSize) => ScaledSize) {
  const relayed = new WeakMap<MetricsListener, MetricsListener>();
  return (handler: MetricsListener): MetricsListener => {
    const known = relayed.get(handler);
    if (known) {
      return known;
    }
    const zoomed: MetricsListener = (metrics) =>
      handler({ window: shrink(metrics.window), screen: shrink(metrics.screen) });
    relayed.set(handler, zoomed);
    return zoomed;
  };
}

/** Draws the app `by` times larger: from this call on, `Dimensions` and
 *  `useWindowDimensions` report the window that many times smaller, the size
 *  the app lays out at, and a `WindowZoom` given the same factor scales the
 *  tree back up to fill the window. Call it once, before the first render.
 *  Returns what puts the window's own size back. */
export function zoomWindow(by: number): () => void {
  const source: DimensionsSource = Dimensions;
  const own = {
    get: source.get.bind(source),
    add: source.addEventListener.bind(source),
    remove: source.removeEventListener?.bind(source),
  };
  const shrink = shrinker(by);
  const relay = relayer(shrink);
  source.get = (dim) => shrink(own.get(dim));
  source.addEventListener = (type, handler) => own.add(type, relay(handler));
  const { remove } = own;
  if (remove) {
    source.removeEventListener = (type, handler) => remove(type, relay(handler));
  }
  return () => {
    source.get = own.get;
    source.addEventListener = own.add;
    source.removeEventListener = own.remove;
  };
}

export const WindowZoomContext = createContext(1);

/** How many times larger the tree is drawn than it is laid out: 1 outside a
 *  zoomed `WindowZoom`. A position the window reports (`measureInWindow`, a
 *  gesture's `moveX`) divided by it is a position in the layout. */
export function useWindowZoom(): number {
  return use(WindowZoomContext);
}
