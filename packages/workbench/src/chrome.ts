import { styles } from '@kromatv/ui/kit';
import { radius } from '@kromatv/ui/tokens';

export const { RULE, RULE_TOP } = styles({
  RULE: { borderBottomWidth: 1, borderBottomColor: 'border' },
  RULE_TOP: { borderTopWidth: 1, borderTopColor: 'border' },
});

// Pulled down a pixel, so the active underline lands on the rule below. Spread into a recipe, so
// it stays a plain object.
export const TAB = {
  paddingVertical: 11,
  paddingHorizontal: 12,
  marginBottom: -1,
  borderBottomWidth: 2,
  borderBottomColor: 'transparent',
  borderTopStartRadius: radius.sm,
  borderTopEndRadius: radius.sm,
} as const;
