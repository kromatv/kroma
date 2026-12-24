import {
  DEFAULT_STYLE_SCOPE,
  resolveStyles,
  type StyleScope,
  sharedStyle,
  style,
  styles,
} from '@kromatv/ui/kit';
import { SCRIM_Z } from '#web/shared/ui/page/page';

const s = styles({
  panel: {
    pointerEvents: 'auto',
    display: 'flex',
    flexDirection: 'column',
    maxHeight: '88%',
    width: '100%',
    overflow: 'hidden',
    radius: 'xl',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'white/10',
    backgroundColor: 'var(--kroma-bg)',
  },
});

export const MODAL_LAYER = style({
  pointerEvents: 'none',
  position: 'fixed',
  inset: 0,
  zIndex: SCRIM_Z + 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  p: 16,
});

export const MODAL_BODY = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  flex: true,
  minHeight: 0,
  overflowY: 'auto',
  px: 28,
  py: 20,
});

export const HEADER_RULE = style({ borderBottomWidth: 1, borderBottomColor: 'white/7' });

export const FOOTER_RULE = style({ borderTopWidth: 1, borderTopColor: 'white/7' });

/** The panel's styles at a width, for `classes(...modalPanel(w))`. */
export function modalPanel(maxWidth: number, scope: StyleScope = DEFAULT_STYLE_SCOPE): object[] {
  return [
    resolveStyles(s, scope).panel,
    sharedStyle(`modal:width:${maxWidth}`, { maxWidth }, scope),
  ];
}
