import path from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { withAppExtension } from './app-extension.ts';

/** The app extension that draws the poster a `.kmov` holds. */
export const POSTERS_TARGET = 'KromaFilmPosters';

const swift = (name: string) => path.join(__dirname, 'film-posters', name);

/** Adds the Thumbnail Extension that gives each download its poster in Files and
 * wherever else iOS shows the file. */
export const withFilmPosters: ConfigPlugin = (config) =>
  withAppExtension(config, {
    target: POSTERS_TARGET,
    bundleSuffix: 'FilmPosters',
    sources: [swift('FilmPosterProvider.swift'), swift('FilmFile.swift')],
    point: {
      identifier: 'com.apple.quicklook.thumbnail',
      principalClass: '$(PRODUCT_MODULE_NAME).FilmPosterProvider',
      attributes: { QLSupportedContentTypes: ['tv.kroma.kmov'], QLThumbnailMinimumDimension: 0 },
    },
  });

export default withFilmPosters;
