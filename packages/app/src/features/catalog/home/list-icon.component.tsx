import { useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';
import type { ListFaceProps } from './billboard-actions.component';

/** A title's place on the viewer's list as a round glass button. */
export function ListIcon({
  mark: { inList, toggle },
  diameter,
}: Readonly<ListFaceProps & { diameter?: number }>) {
  const t = useT();

  return (
    <IconButton
      variant="glass"
      diameter={diameter}
      icon={inList ? 'bookmark-filled' : 'bookmark'}
      label={inList ? t('content.removeFromList') : t('content.addToList')}
      pressed={inList}
      active={inList}
      onPress={toggle}
    />
  );
}
