import { Dimensions, Platform } from 'react-native';
import { CANVAS } from '#ui/core/tokens/layout';

export interface StageFit {
  scale: number;
  width: number;
  height: number;
}

/**
 * The 10-foot canvas for a window of `windowW` x `windowH`.
 *
 * The scale is the largest that keeps the design canvas whole, so type is drawn
 * at the size it was designed at relative to the window, and the canvas then
 * takes the whole window in those same units: a wide window earns columns, a
 * tall one earns rows, and neither keeps a bar. It never goes under the design
 * canvas on either side.
 */
export function fitStage(windowW: number, windowH: number): StageFit {
  if (windowW <= 0 || windowH <= 0) {
    return { scale: 1, ...CANVAS };
  }
  const scale = Math.min(windowH / CANVAS.height, windowW / CANVAS.width);
  return { scale, width: Math.round(windowW / scale), height: Math.round(windowH / scale) };
}

/** How tall the stage is on this television now, the design canvas elsewhere. */
export function stageHeight(): number {
  if (!Platform.isTV) {
    return CANVAS.height;
  }
  const { width, height } = Dimensions.get('window');
  return fitStage(width, height).height;
}
