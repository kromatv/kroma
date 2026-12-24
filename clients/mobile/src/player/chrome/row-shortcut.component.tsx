import { IconButton, type IconName } from '@kromatv/ui/kit';

/** One round button under the scrub bar. Its label is for whoever listens. */
export function RowShortcut(
  props: Readonly<{ icon: IconName; label: string; active?: boolean; onPress: () => void }>,
) {
  return <IconButton diameter={40} glyph={20} {...props} />;
}
