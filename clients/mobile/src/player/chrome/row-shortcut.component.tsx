import { IconButton, type IconName } from '@kromatv/ui/kit';
import { PICTURE_BUTTON } from '#mobile/player/player-buttons';

/** One round button under the scrub bar. Its label is for whoever listens. */
export function RowShortcut(
  props: Readonly<{ icon: IconName; label: string; active?: boolean; onPress: () => void }>,
) {
  return <IconButton {...PICTURE_BUTTON} {...props} />;
}
