import { posterArt } from '#ui/lib/image/sample-art';

const COUNT = 50;

export const TAGS = Array.from({ length: COUNT }, (_, at) => `v1.2.0-beta.${COUNT - at}`);

export const WORKS = [
  { artist: 'Ornella Binni', art: posterArt(0) },
  { artist: 'Tom Byrom', art: posterArt(1) },
  { artist: 'Vladimir Malyavko', art: posterArt(2) },
] as const;
