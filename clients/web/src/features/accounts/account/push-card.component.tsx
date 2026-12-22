import { PUSH_BLOCKER_LABEL } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button, Callout, Switch, Text } from '@kromatv/ui/kit';
import { usePushSettings } from '#web/features/accounts/account/use-push-settings.hook';
import { SettingCard } from '#web/shared/ui/page/setting-card.component';

function testWords(delivered: number | null): MessageKey {
  if (delivered === null) {
    return 'push.testHint';
  }
  return delivered > 0 ? 'push.testSent' : 'push.testFailed';
}

function PushTest({ push }: Readonly<{ push: ReturnType<typeof usePushSettings> }>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textMuted" flex minW={160}>
        {t(testWords(push.delivered))}
      </Text>
      <Button
        variant="glass"
        size="sm"
        icon="send"
        label={t('push.sendTest')}
        onPress={() => void push.sendTest()}
        loading={push.busy}
      />
    </>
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
    <SettingCard
      icon={subscribed ? 'bell-ringing' : 'bell-off'}
      title={t('push.title')}
      description={t('push.description')}
      aside={blocker ? undefined : toggle}
      footer={subscribed && !blocker ? <PushTest push={push} /> : undefined}
    >
      {blocker ? (
        <Callout.Root size="sm">
          <Callout.Title>{t(PUSH_BLOCKER_LABEL[blocker])}</Callout.Title>
        </Callout.Root>
      ) : null}
      {error ? (
        <Text variant="meta" color="danger">
          {error}
        </Text>
      ) : null}
    </SettingCard>
  );
}
