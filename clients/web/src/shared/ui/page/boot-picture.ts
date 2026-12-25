import {
  COVER_FADE_MS,
  COVER_FILTER,
  COVER_HOLD_MS,
  COVER_POSITION,
  COVER_ZOOM,
  driftStart,
  SPLASH_VEIL,
  SPLASH_VIGNETTE,
} from '@kromatv/ui/splash-look';

/** The rules that draw the picture at `src` behind the lockup of `BootScreen`,
 * where the sign-in page has it when it takes over in a `window` of this size. */
export function bootPictureCss(src: string, window: { width: number; height: number }): string {
  const { x, y } = driftStart(window, COVER_HOLD_MS + COVER_FADE_MS);
  return [
    '.kroma-boot{overflow:hidden}.kroma-boot img{position:relative;z-index:1}',
    '.kroma-boot::before,.kroma-boot::after{content:"";position:absolute;inset:0}',
    `.kroma-boot::before{background:url("${src}") ${COVER_POSITION}/cover;filter:${COVER_FILTER};`,
    `transform:translate(${x * 100}%,${y * 100}%) scale(${COVER_ZOOM})}`,
    `.kroma-boot::after{background:${SPLASH_VIGNETTE},${SPLASH_VEIL}}`,
  ].join('');
}
