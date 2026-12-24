// How the player chrome fits itself to the stage it is drawn on. Every number
// below is at design scale; `chromeMetrics` returns the multiplier to draw at.

import { breakpoint, gutter } from '#ui/core/tokens';
import type { ControlId } from './nav';

export const CONTROL_SIZE: Record<ControlId, number> = {
  rewind: 56,
  play: 80,
  forward: 56,
  next: 56,
  volume: 56,
  subtitles: 56,
  audio: 56,
  settings: 56,
  cast: 56,
  pip: 56,
  fullscreen: 56,
};

export const VOLUME_RAIL = 96;
export const TRANSPORT_GAP = 20;
export const CLUSTER_GAP = 14;
export const GUTTER = 34;
// Fallback for the measured transport height until `onLayout` first answers: a
// zero here would draw the skip-intro pill through the seek bar.
export const TRANSPORT_HEIGHT = 164;
export const ROW_GAP = 24;
export const TOP_BAR_HEIGHT = 96;
export const TOP_BAR_PADDING = 26;
export const CONTROLS_FOOT = 28;
/** The disc every button of the top bar is, never smaller: the smallest comfortable touch target. */
export const BAR_BUTTON = 44;

/** What the chrome is drawn at on a television, which is read from a sofa. */
export const TV_SCALE = 1.3;

const TRANSPORT: ReadonlySet<ControlId> = new Set<ControlId>(['rewind', 'play', 'forward']);

export const isTransport = (id: ControlId): boolean => TRANSPORT.has(id);

// The floor the chrome may shrink to: 56 × 0.78 ≈ 44px, the smallest
// comfortable touch target. Below this the row sheds instead of shrinking.
export const MIN_SCALE = 0.78;

// Quantized so a window drag neither mints a <Box> style-cache entry per pixel
// nor re-lays-out the row on every one of them.
const STEP = 0.02;

export interface ChromeMetrics {
  scale: number;
  controls: ControlId[];
  rail: boolean;
  overflow: ControlId[];
  /** The settings stand in the top bar, on a stage too narrow for them in the row. */
  settingsInBar: boolean;
  clusterWidth: number;
}

// What the row moves into the settings panel, in order, once shrinking would
// take a circle below the touch-target floor. Ordered by how often a control is
// reached for; nothing is lost, it is all reported as `overflow`.
const SHED: readonly (readonly ControlId[])[] = [
  ['pip'],
  ['audio'],
  ['subtitles'],
  ['next'],
  ['volume'],
  ['cast'],
  ['rewind', 'forward'],
];

/** What the chrome is drawn over. A side of 0 is not measured yet. */
export interface Stage {
  width: number;
  height?: number;
  /** A television draws the design at {@link TV_SCALE} where it fits whole. */
  tv?: boolean;
}

type Clusters = 1 | 2;

interface RowFit {
  controls: ControlId[];
  rail: boolean;
  clusters: Clusters;
}

const isPhone = (stageWidth: number): boolean => stageWidth > 0 && stageWidth < breakpoint.md;

function rowWidth(
  ids: readonly ControlId[],
  { gap, rail }: { gap: number; rail: boolean },
): number {
  const controls = ids.reduce(
    (sum, id) => sum + CONTROL_SIZE[id] + (id === 'volume' && rail ? VOLUME_RAIL : 0),
    0,
  );
  return controls + Math.max(0, ids.length - 1) * gap;
}

function clusterWidth({ controls, rail }: Omit<RowFit, 'clusters'>): number {
  return rowWidth(
    controls.filter((id) => !isTransport(id)),
    { gap: CLUSTER_GAP, rail },
  );
}

// Every way this row can be drawn, widest first: the design, the rail
// collapsed, then one SHED step after another.
function rowFits(row: readonly ControlId[], clusters: Clusters): [RowFit, ...RowFit[]] {
  let controls = [...row];
  const fits: [RowFit, ...RowFit[]] = [{ controls, rail: true, clusters }];
  if (controls.includes('volume')) {
    fits.push({ controls, rail: false, clusters });
  }
  for (const shed of SHED) {
    const next = controls.filter((id) => !shed.includes(id));
    // A control the flags already left out is not a step.
    if (next.length === controls.length) {
      continue;
    }
    if (shed.some(isTransport)) {
      fits.push({ controls, rail: false, clusters: 1 });
    }
    controls = next;
    fits.push({ controls, rail: false, clusters });
  }
  return fits;
}

// Two row gaps, not one: the gap falls on both sides of the transport
// (spacer | transport | cluster), which is what keeps the transport centred.
function designWidth(fit: RowFit): number {
  const transport = rowWidth(fit.controls.filter(isTransport), {
    gap: TRANSPORT_GAP,
    rail: fit.rail,
  });
  return GUTTER * 2 + transport + ROW_GAP * 2 + clusterWidth(fit) * fit.clusters;
}

// An unmeasured stage (0) is treated as roomy, so the first frame draws the
// full row rather than the floor.
function scaleFor(fit: RowFit, stageWidth: number): number {
  const needed = designWidth(fit);
  if (stageWidth <= 0 || needed <= 0) {
    return 1;
  }
  const ratio = stageWidth / needed;
  return ratio >= 1 ? 1 : quantize(ratio);
}

// The most the chrome may be drawn at before the transport climbs into the top
// bar, as on a phone's picture above a docked panel.
const heightRatio = (stageHeight: number): number =>
  (stageHeight - BAR_BUTTON) / (TOP_BAR_PADDING + TRANSPORT_HEIGHT + CONTROLS_FOOT);

// An unmeasured stage (0) is roomy here too.
function heightScale(stageHeight: number): number {
  if (stageHeight <= 0) {
    return 1;
  }
  return Math.max(MIN_SCALE, Math.min(1, quantize(heightRatio(stageHeight))));
}

function drawnLarge(fit: RowFit, { width, height = 0, tv = false }: Stage): boolean {
  const row = designWidth(fit) - GUTTER * 2;
  const wide = width <= 0 || width >= row * TV_SCALE + gutter.tv * 2;
  const tall = height <= 0 || heightRatio(height) >= TV_SCALE;
  return tv && wide && tall;
}

function measure(
  fit: RowFit,
  scale: number,
  row: readonly ControlId[],
): Omit<ChromeMetrics, 'settingsInBar'> {
  return {
    scale,
    controls: fit.controls,
    rail: fit.rail,
    overflow: row.filter((id) => !fit.controls.includes(id)),
    clusterWidth: Math.round(clusterWidth(fit) * scale),
  };
}

// Rounded away from float noise: 0.02 × 39 is not 0.78 in binary floating point.
function quantize(scale: number): number {
  return Math.round(Math.floor(scale / STEP) * STEP * 100) / 100;
}

/**
 * How the control row fits a stage: draw it as large as the stage allows,
 * and where that would take a circle below the touch-target floor, shed a
 * control and ask again. The row never wraps onto a second line. The returned
 * `controls` is both what is drawn and what the nav machine steps through, so
 * nothing focusable is ever off screen. A short stage shrinks the row
 * too, down to the same floor. On a phone's width the settings go to the top bar,
 * so the transport stands in the middle of the stage.
 */
export function chromeMetrics(row: readonly ControlId[], stage: Stage): ChromeMetrics {
  const settingsInBar = isPhone(stage.width);
  const drawn = settingsInBar ? row.filter((id) => id !== 'settings') : row;
  const fits = rowFits(drawn, settingsInBar ? 2 : 1);
  if (drawnLarge(fits[0], stage)) {
    return { ...measure(fits[0], TV_SCALE, drawn), settingsInBar };
  }
  let last = fits[0];
  for (const fit of fits) {
    last = fit;
    const scale = scaleFor(fit, stage.width);
    if (scale >= MIN_SCALE) {
      const shown = Math.min(scale, heightScale(stage.height ?? 0));
      return { ...measure(fit, shown, drawn), settingsInBar };
    }
  }
  // Narrower than even the last row: hold the floor rather than shed play itself.
  return { ...measure(last, MIN_SCALE, drawn), settingsInBar };
}

export function px(scale: number, size: number): number {
  return Math.round(size * scale);
}

/** The disc of a button of the top bar at this scale. */
export function barButton(scale: number): number {
  return Math.max(BAR_BUTTON, px(scale, BAR_BUTTON));
}

/** What the chrome keeps from the sides of the stage: at a television's size, the safe
 * margin of every other screen there. */
export function sideGutter(scale: number): number {
  return scale > 1 ? gutter.tv : px(scale, GUTTER);
}

/** Where the buttons of the top bar end, which is where the picture has the stage to itself. */
export function topRowFoot(scale: number): number {
  return px(scale, TOP_BAR_PADDING) + barButton(scale);
}

export type Px = (size: number) => number;

const SHORT_STAGE = 600;

/** Whether a stage is too short for the full countdown card, as a phone's
 * inline picture or a phone on its side is. An unmeasured stage (0) is roomy. */
export function shortStage(stageHeight: number, scale: number): boolean {
  return stageHeight > 0 && stageHeight < px(scale, SHORT_STAGE);
}

export const scaler =
  (scale: number): Px =>
  (size) =>
    px(scale, size);

export const PANEL_FRACTION = 0.44;
export const PANEL_MAX = 720;
// The width below which the panel covers the whole stage instead: 44% of a
// phone-width browser is 170px, which sets every row label one letter per line.
export const PANEL_MIN = 420;

// The gap kept on each side of the shrunken picture. Shared with panelGeometry
// rather than duplicated, so the two constraints can't disagree on it.
export const CARD_MARGIN = 64;

export const MIN_CARD_SCALE = 0.2;

export interface PanelGeometry {
  width: number;
  covers: boolean;
}

/** Where the settings panel sits on this stage, and whether the video still has
 * somewhere to shrink to beside it. */
export function panelGeometry(stageWidth: number): PanelGeometry {
  if (stageWidth <= 0) {
    return { width: PANEL_MAX, covers: false };
  }
  const share = Math.min(stageWidth * PANEL_FRACTION, PANEL_MAX);
  const wanted = Math.max(share, PANEL_MIN);
  // Asked in the same terms the card is laid out in, margins included: a rule
  // stated as a bare fraction of the stage leaves the card nothing to occupy.
  const card = stageWidth - wanted - CARD_MARGIN * 2;
  const covers = card < stageWidth * MIN_CARD_SCALE;
  return { width: covers ? stageWidth : wanted, covers };
}
