import { styles, typeSpec as textRoles } from '@kromatv/ui/kit';

/** The small capitals over a row of a title page. */
export const sectionLabel = styles({
  label: {
    fontSize: textRoles.sectionTv.size,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});
