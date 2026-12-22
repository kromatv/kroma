import type { Watcher } from '@kromatv/client/together';
import type { RoomPresence } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, InputGroup, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRoomMessage } from '#app/features/together/room/use-room-message.hook';

const sDefinition = styles({ pill: { radius: 'pill' } });

function Send({ label, onPress }: Readonly<{ label: string; onPress: () => void }>) {
  return (
    <InputGroup.Addon align="inline-end">
      <InputGroup.IconButton
        icon="arrow-up"
        variant="primary"
        radius="pill"
        label={label}
        onPress={onPress}
      />
    </InputGroup.Addon>
  );
}

/** The field `me` writes to the room in, a pill whose round send button shows
 *  once there is a message to send; Enter sends it too. */
export function RoomComposer({ session, me }: Readonly<{ session: RoomPresence; me: Watcher }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const draft = useRoomMessage(session, me);
  return (
    <Box gap={6}>
      <InputGroup.Root label={t('together.write')} invalid={draft.invalid} style={s.pill}>
        <InputGroup.Input
          placeholder={t('together.write')}
          value={draft.text}
          onValueChange={draft.setText}
          onSubmit={draft.send}
        />
        {draft.ready ? <Send label={t('together.send')} onPress={draft.send} /> : null}
      </InputGroup.Root>
      {draft.failed ? (
        <Text variant="meta" color="danger">
          {t('together.messageFailed')}
        </Text>
      ) : null}
    </Box>
  );
}
