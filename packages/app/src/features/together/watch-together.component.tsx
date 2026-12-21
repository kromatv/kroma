import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { CONTROL, IconButton, Tooltip, useEntryDefaults } from '@kromatv/ui/kit';
import { useState } from 'react';
import { StartSheet } from '#app/features/together/start-sheet.component';
import { useRoomsHeld } from '#app/features/together/use-rooms-held.hook';

/** The title page's Watch together button and the sheet it opens on `item`,
 *  drawn only when the server can hold rooms and the title has an item to play. */
export function WatchTogether({
  item,
  title,
}: Readonly<{ item: MediaItem | null; title: string }>) {
  const t = useT();
  const entryDefaults = useEntryDefaults();
  const held = useRoomsHeld();
  const [open, setOpen] = useState(false);
  if (!held || !item) {
    return null;
  }
  return (
    <>
      <Tooltip label={t('together.watch')}>
        <IconButton
          diameter={CONTROL[entryDefaults.size].height}
          glyph={20}
          icon="users-group"
          label={t('together.watch')}
          onPress={() => setOpen(true)}
        />
      </Tooltip>
      {open ? <StartSheet item={item} title={title} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
