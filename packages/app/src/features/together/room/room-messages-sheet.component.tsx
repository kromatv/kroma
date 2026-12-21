import type { Watcher } from '@kromatv/client/together';
import type { RoomMessage, RoomSession } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Bubble, Dialog, Field, Message, MessageScroller, Text } from '@kromatv/ui/kit';
import { useRoomMessage } from '#app/features/together/room/use-room-message.hook';

const TRANSCRIPT_HEIGHT = 320;

interface RoomMessagesSheetProps {
  session: RoomSession;
  me: Watcher;
  messages: readonly RoomMessage[];
  onClose: () => void;
}

/** The sheet the messages button opens: what everyone wrote while watching,
 *  oldest first, each under its writer's name but `me`'s own, then a field
 *  and Send, which writes to everyone else. */
export function RoomMessagesSheet({
  session,
  me,
  messages,
  onClose,
}: Readonly<RoomMessagesSheetProps>) {
  const t = useT();
  return (
    <Dialog.Root open onClose={onClose} title={t('together.messages')} width="sm">
      <Dialog.Panel>
        <Transcript messages={messages} me={me} />
      </Dialog.Panel>
      <Dialog.Footer>
        <Compose session={session} me={me} />
      </Dialog.Footer>
    </Dialog.Root>
  );
}

function Compose({ session, me }: Readonly<{ session: RoomSession; me: Watcher }>) {
  const t = useT();
  const draft = useRoomMessage(session, me);
  return (
    <Box gap={12}>
      <Field.Root
        label={t('together.write')}
        hideLabel
        invalid={draft.invalid}
        error={draft.failed ? t('together.messageFailed') : undefined}
      >
        <Field.Input
          placeholder={t('together.write')}
          value={draft.text}
          onValueChange={draft.setText}
          onSubmit={draft.send}
        />
      </Field.Root>
      <Dialog.Actions
        onConfirm={draft.send}
        confirmLabel={t('together.send')}
        busy={draft.busy}
        disabled={!draft.ready}
      />
    </Box>
  );
}

function Transcript({ messages, me }: Readonly<{ messages: readonly RoomMessage[]; me: Watcher }>) {
  const t = useT();
  if (messages.length === 0) {
    return (
      <Text variant="body" color="textMuted">
        {t('together.noMessages')}
      </Text>
    );
  }
  return (
    <Box h={TRANSCRIPT_HEIGHT}>
      <MessageScroller.Root autoScroll label={t('together.messages')}>
        {messages.map((message) => (
          <MessageScroller.Item key={message.id} id={String(message.id)}>
            {message.by.userId === me.userId ? (
              <Mine message={message} />
            ) : (
              <Theirs message={message} />
            )}
          </MessageScroller.Item>
        ))}
      </MessageScroller.Root>
    </Box>
  );
}

function Mine({ message }: Readonly<{ message: RoomMessage }>) {
  return (
    <Message.Root align="end">
      <Bubble.Root variant="primary">{message.text}</Bubble.Root>
    </Message.Root>
  );
}

function Theirs({ message }: Readonly<{ message: RoomMessage }>) {
  return (
    <Message.Root align="start">
      <Message.Header>{message.by.name}</Message.Header>
      <Bubble.Root variant="secondary">{message.text}</Bubble.Root>
    </Message.Root>
  );
}
