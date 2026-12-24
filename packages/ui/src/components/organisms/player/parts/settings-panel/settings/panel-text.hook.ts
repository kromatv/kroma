import { styles, useStyles } from '#ui/core';
import { typeSpec } from '#ui/core/tokens';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { ROW_INSET } from './panel-style';

const ROW = { fontSize: typeSpec.cardTitle.size, lineHeight: 22 } as const;
const UNDER = { fontSize: typeSpec.label.size, lineHeight: 21 } as const;
const VALUE = { mt: 2, color: 'text/50' } as const;
const HINT = { mt: 12, mx: ROW_INSET, color: 'text/50' } as const;
const EMPTY = { px: ROW_INSET, py: 4, color: 'textDim' } as const;

const near = styles({
  heading: { text: 'subheading' },
  label: { text: 'label', ...ROW },
  strong: { text: 'label', ...ROW, fontWeight: '700' },
  section: { text: 'label', fontWeight: '700' },
  value: { text: 'meta', ...UNDER, ...VALUE },
  hint: { text: 'body', ...UNDER, ...HINT },
  empty: { text: 'body', ...UNDER, ...EMPTY },
  note: { text: 'meta', fontWeight: '600' },
  badge: { text: 'overline', color: 'aiLabel' },
});

const far = styles({
  heading: { text: 'subheadingTv' },
  label: { text: 'labelTv' },
  strong: { text: 'strongTv' },
  section: { text: 'sectionTv' },
  value: { text: 'metaTv', ...VALUE },
  hint: { text: 'captionTv', ...HINT },
  empty: { text: 'captionTv', ...EMPTY },
  note: { text: 'footnoteTv' },
  badge: { text: 'overlineTv', color: 'aiLabel' },
});

/** The type of every line of the settings panel: read from a sofa on a television,
 * from the hand or the desk everywhere else. */
export function usePanelText() {
  return useStyles(useEntryDefaults().size === 'tv' ? far : near);
}
