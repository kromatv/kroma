import { PUSH_BLOCKER_LABEL } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, ListRow, Switch, Text } from '@kromatv/ui/kit';
import { NoteRow } from '#web/features/accounts/account/note-row.component';
import { PrefRow } from '#web/features/accounts/account/ui';
import { usePushSettings } from '#web/features/accounts/account/use-push-settings.hook';

function testWords(delivered: number | null): MessageKey {
  if (delivered === null) {
    return 'push.testHint';
  }
  return delivered > 0 ? 'push.testSent' : 'push.testFailed';
}

function PushTest({ push }: Readonly<{ push: ReturnType<typeof usePushSettings> }>) {
  const t = useT();
  return (
    <ListRow.Root>
      <Text variant="meta" color="textMuted">
        {t(testWords(push.delivered))}
      </Text>
      <ListRow.Trailing>
        <Button
          variant="glass"
          size="sm"
          icon="send"
          label={t('push.sendTest')}
          onPress={() => void push.sendTest()}
          loading={push.busy}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** Whether this device receives pushes: one switch and a test once it is on, or
 * what stops a browser that cannot. */
export function PushCard() {
  const t = useT();
  const push = usePushSettings();
  const { blocker, subscribed, error } = push;
  const toggle = (
    <Switch
      checked={subscribed}
      disabled={push.busy}
      onCheckedChange={() => void push.toggle()}
      label={t('push.title')}
    />
  );
  return (
    <ListRow.Group>
      <PrefRow
        icon={subscribed ? 'bell-ringing' : 'bell-off'}
        label={t('push.title')}
        desc={t('push.description')}
        control={blocker ? null : toggle}
      />
      {blocker ? <NoteRow text={t(PUSH_BLOCKER_LABEL[blocker])} /> : null}
      {error ? <NoteRow text={error} color="danger" /> : null}
      {subscribed && !blocker ? <PushTest push={push} /> : null}
    </ListRow.Group>
  );
}
