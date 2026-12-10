import { useT } from '@kromatv/module-sdk';
import { Box, Field, type IconName, IconWell, ListRow, Row, Switch, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { Automation } from './api.gen';
import type { AutomationDraft } from './automation-draft';

type Change = (fields: Partial<AutomationDraft>) => void;

/** The form's draft and the way to change it. */
export interface DraftProps {
  draft: AutomationDraft;
  change: Change;
}

function Group({
  icon,
  title,
  children,
}: Readonly<{ icon: IconName; title: string; children: ReactNode }>) {
  return (
    <Box gap={14}>
      <Row gap={12} align="center">
        <IconWell name={icon} size="xs" />
        <Text variant="cardTitle">{title}</Text>
      </Row>
      {children}
    </Box>
  );
}

/** Home Assistant's webhook and any other: on the server's network for an
 *  account that manages it, else public addresses only. */
export function Webhooks({
  draft,
  change,
  serverNetwork,
}: Readonly<DraftProps & { serverNetwork: boolean }>) {
  return (
    <>
      <HomeAssistant draft={draft} change={change} serverNetwork={serverNetwork} />
      <OtherWebhook draft={draft} change={change} />
    </>
  );
}

function HomeAssistant({
  draft,
  change,
  serverNetwork,
}: Readonly<DraftProps & { serverNetwork: boolean }>) {
  const t = useT();

  return (
    <Group icon="smart-home" title={t('lights.homeAssistant')}>
      <Field.Root
        label={t('settings.homeAssistantUrl')}
        value={draft.homeAssistantUrl}
        onValueChange={(homeAssistantUrl) => change({ homeAssistantUrl })}
      >
        <Field.Input type="url" />
        <Field.Hint>
          {serverNetwork ? t('settings.homeAssistantUrlHelp') : t('lights.homeAssistantPublicHelp')}
        </Field.Hint>
      </Field.Root>
    </Group>
  );
}

function OtherWebhook({ draft, change }: Readonly<DraftProps>) {
  const t = useT();

  return (
    <Group icon="webhook" title={t('lights.otherWebhook')}>
      <Field.Root
        label={t('settings.webhookUrl')}
        value={draft.webhookUrl}
        onValueChange={(webhookUrl) => change({ webhookUrl })}
      >
        <Field.Input type="url" />
        <Field.Hint>{t('settings.webhookUrlHelp')}</Field.Hint>
      </Field.Root>
    </Group>
  );
}

/** A broker on the server's network, its account and the start of its topics. */
export function Broker({ draft, change, kept }: Readonly<DraftProps & { kept: Automation }>) {
  const t = useT();

  return (
    <Group icon="broadcast" title={t('lights.mqttTitle')}>
      <Field.Root
        label={t('settings.mqttBroker')}
        value={draft.mqttBroker}
        onValueChange={(mqttBroker) => change({ mqttBroker })}
      >
        <Field.Input type="url" />
        <Field.Hint>{t('settings.mqttBrokerHelp')}</Field.Hint>
      </Field.Root>
      <BrokerAccount draft={draft} change={change} kept={kept} />
      <Field.Root
        label={t('settings.mqttTopic')}
        value={draft.mqttTopic}
        onValueChange={(mqttTopic) => change({ mqttTopic })}
      >
        <Field.Input placeholder="kroma" />
        <Field.Hint>{t('settings.mqttTopicHelp')}</Field.Hint>
      </Field.Root>
    </Group>
  );
}

function BrokerAccount({ draft, change, kept }: Readonly<DraftProps & { kept: Automation }>) {
  const t = useT();

  return (
    <Row gap={12} wrap>
      <Box flex={1} minW={200}>
        <Field.Root
          label={t('settings.mqttUser')}
          value={draft.mqttUser}
          onValueChange={(mqttUser) => change({ mqttUser })}
        />
      </Box>
      <Box flex={1} minW={200}>
        <BrokerPassword draft={draft} change={change} kept={kept} />
      </Box>
    </Row>
  );
}

function BrokerPassword({ draft, change, kept }: Readonly<DraftProps & { kept: Automation }>) {
  const t = useT();

  return (
    <Field.Root
      label={t('settings.mqttPassword')}
      value={draft.mqttPassword}
      onValueChange={(mqttPassword) => change({ mqttPassword })}
    >
      <Field.Input type="password" />
      {kept.mqttPasswordSet ? <Field.Hint>{t('lights.passwordKept')}</Field.Hint> : null}
    </Field.Root>
  );
}

/** Whether an event names the title playing, or only what kind of title it is. */
export function NameTheTitle({ draft, change }: Readonly<DraftProps>) {
  const t = useT();

  return (
    <ListRow.Group size="sm">
      <ListRow.Root size="sm" ground="surface" chevron={false}>
        <ListRow.Label>{t('settings.sendTitle')}</ListRow.Label>
        <ListRow.Hint>{t('settings.sendTitleHelp')}</ListRow.Hint>
        <ListRow.Trailing>
          <Switch
            label={t('settings.sendTitle')}
            checked={draft.sendTitle}
            onCheckedChange={(sendTitle) => change({ sendTitle })}
          />
        </ListRow.Trailing>
      </ListRow.Root>
    </ListRow.Group>
  );
}
