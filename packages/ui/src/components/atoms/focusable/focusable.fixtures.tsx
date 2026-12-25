import { styles } from '#ui/core';

export const s = styles({
  demo: { py: 16, px: 28, radius: 'xl', bg: 'surface2' },
  member: {
    flex: true,
    row: true,
    align: 'center',
    gap: 12,
    px: 14,
    py: 10,
    ':hover': { bg: 'surface3' },
    ':focus': { bg: 'accentSoft' },
  },
  follow: { row: true, align: 'center', px: 14, py: 12, radius: 'lg', bg: 'surface2' },
  followTitle: {
    flex: true,
    color: 'text',
    'group:hover': { color: 'accent' },
    'group:focus': { color: 'accent' },
  },
  followMark: {
    color: 'textDim',
    'group:hover': { color: 'accent' },
    'group:focus': { color: 'accent' },
  },
  trash: { center: true, w: 40, h: 40, radius: 'md', mx: 6 },
  tile: { w: 140, gap: 10 },
  art: { aspect: 2 / 3, radius: 'xl', overflow: 'hidden' },
});
