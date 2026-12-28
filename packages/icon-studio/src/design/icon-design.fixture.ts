import { FIRST_DESIGN, type IconDesign } from './icon-design';

export const designOf = (changed: Partial<IconDesign> = {}): IconDesign => ({
  ...FIRST_DESIGN,
  ...changed,
});

export const BELL = {
  kind: 'drawing',
  name: 'tabler:bell',
  body: '<path fill="none" stroke="currentColor" stroke-width="2" d="M4 6h16"/>',
  box: [0, 0, 24, 24],
} satisfies IconDesign['glyph'];
