import type { MediaItem } from '@kromatv/client/media';
import { canDirectPlay } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { useSyncExternalStore } from 'react';

const subscribeNever = () => () => {};

/** Why this browser cannot play `item` as it is on disk, when it cannot. */
export function DirectPlayNotice({ item }: Readonly<{ item: MediaItem }>) {
  const t = useT();
  // Client only: the codecs are the browser's, and a server render would not match.
  const unsupported = useSyncExternalStore(
    subscribeNever,
    () => {
      const verdict = canDirectPlay(item);
      return verdict.canDirectPlay ? null : t(verdict.messageKey, verdict.messageVars);
    },
    () => null,
  );
  if (!unsupported) {
    return null;
  }
  return (
    <Text variant="meta" color="textMuted" mt={14} onArt>
      {unsupported}
    </Text>
  );
}
