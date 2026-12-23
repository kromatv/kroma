import { type ColorToken, colors } from '@kromatv/ui/tokens';
import { SURFACES, VIEWPORTS, type ViewportName } from '../story/viewport';
import type { Choice } from './toolbar-menu.component';

const VIEWPORT_NAMES: readonly ViewportName[] = ['fit', 'tv', 'phone', 'tablet'];

const FRAME_CHOICES: readonly Choice<ViewportName>[] = VIEWPORT_NAMES.map((value) => {
  const frame = VIEWPORTS[value];
  return {
    value,
    label: frame?.label ?? value,
    glyph: frame?.glyph,
    note: frame?.size ? `${frame.size.width} × ${frame.size.height}` : undefined,
  };
});

const SURFACE_LABEL: Record<(typeof SURFACES)[number], string> = {
  bg: 'Page',
  surface1: 'Card',
  surface2: 'Raised',
};

const SURFACE_CHOICES: readonly Choice<ColorToken>[] = SURFACES.map((token) => ({
  value: token,
  label: SURFACE_LABEL[token],
  swatch: colors[token],
}));

export { FRAME_CHOICES, SURFACE_CHOICES };
