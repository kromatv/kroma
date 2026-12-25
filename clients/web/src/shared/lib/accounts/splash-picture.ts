import type { SplashEntry } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';

// The widest rendition the server keeps.
const WIDTH = 960;

/** The picture of a sign-in slideshow entry, at the width the screens draw it. */
export const splashPicture = ({ backdropUrl }: Pick<SplashEntry, 'backdropUrl'>): string =>
  sizedImageUrl(backdropUrl, WIDTH) ?? backdropUrl;
