import { shade } from '@kromatv/ui/kit';

/** How far down the top bar's darkening reaches. */
export const SCRIM_HEIGHT = 176;

/** The darkening that keeps the top bar readable over bright art, as a ramp
 *  over a ground `height` px tall. A screen that draws it inside its own ground,
 *  under its heading, keeps that heading out from under the bar's copy. */
export function topBarRamp(height: number): string {
  const at = (px: number) => `${Math.round((px / height) * 10_000) / 100}%`;
  return `linear-gradient(180deg, ${shade(0.86)} 0%, ${shade(0.72)} ${at(SCRIM_HEIGHT * 0.55)}, transparent ${at(SCRIM_HEIGHT)})`;
}
