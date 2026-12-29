// What a screen assumes until it has measured itself. Not a limit: more room gives more columns
// and more rows.

import { fitStage, webDocument, webWindow } from '@kromatv/ui/kit';

/** The design canvas, in the pixels the layout is authored in. */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** The gutter every full-screen surface keeps clear at the panel edges. */
export const SCREEN_PAD = 64;

/** The design's content width: the stage inside its gutters. */
export const CONTENT_W = STAGE_W - SCREEN_PAD * 2;

/**
 * Fit the canvas to a browser window: `#root` is drawn at the fitted size,
 * centred in the window by the body's flex box and scaled to it, so it fills
 * the window edge to edge. The `transform` also makes `#root` the containing
 * block for the app's `position: fixed` layers, so they fill the stage rather
 * than the window. Web shells only.
 */
export function installStage(): void {
  const doc = webDocument();
  const win = webWindow();
  if (!doc || !win) {
    return;
  }
  const style = doc.createElement('style');
  style.textContent = `
    html, body { height: 100%; margin: 0; overflow: hidden; background: var(--kroma-bg, #0a0a0c); }
    body { display: flex; align-items: center; justify-content: center; }
    #root {
      flex: none;
      width: var(--kroma-stage-width, ${STAGE_W}px);
      height: var(--kroma-stage-height, ${STAGE_H}px);
      transform: scale(var(--kroma-stage-scale, 1));
      transform-origin: center center;
      overflow: hidden;
    }
  `;
  doc.head.appendChild(style);

  const apply = () => {
    const fit = fitStage(win.innerWidth, win.innerHeight);
    const root = doc.documentElement.style;
    root.setProperty('--kroma-stage-scale', String(fit.scale));
    root.setProperty('--kroma-stage-width', `${fit.width}px`);
    root.setProperty('--kroma-stage-height', `${fit.height}px`);
  };
  apply();
  win.addEventListener('resize', apply);
}
