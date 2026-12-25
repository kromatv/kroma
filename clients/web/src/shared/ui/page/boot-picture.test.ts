import { COVER_FILTER, SPLASH_VEIL, SPLASH_VIGNETTE } from '@kromatv/ui/splash-look';
import { expect, it } from 'vitest';
import { bootPictureCss } from './boot-picture';

const SRC = '/api/images/splash/7?w=960';

it('draws the picture under the grade of the sign-in page, and the lockup over both', () => {
  const css = bootPictureCss(SRC, { width: 1280, height: 720 });

  expect(css).toContain(`background:url("${SRC}") 50% 40%/cover;filter:${COVER_FILTER}`);
  expect(css).toContain(`.kroma-boot::after{background:${SPLASH_VIGNETTE},${SPLASH_VEIL}}`);
  expect(css).toContain('.kroma-boot img{position:relative;z-index:1}');
});

it('starts where the drift of a window of that size starts', () => {
  const phone = bootPictureCss(SRC, { width: 400, height: 800 });
  const desktop = bootPictureCss(SRC, { width: 1920, height: 1080 });

  expect(phone).toContain('transform:translate(6%,4%) scale(1.14)');
  expect(desktop).toMatch(/transform:translate\(3\.\d+%,2\.\d+%\) scale\(1\.14\)/);
});
