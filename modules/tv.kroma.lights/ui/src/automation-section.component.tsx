import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, ListRow, Section, Surface, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  type Automation,
  type Delivery,
  useAutomation,
  useRehearse,
  useSetAutomation,
} from './api.gen';
import {
  type AutomationDraft,
  automationProblem,
  changeOf,
  draftOf,
  unchanged,
} from './automation-draft';

type Change = (fields: Partial<AutomationDraft>) => void;

interface DraftProps {
  draft: AutomationDraft;
  change: Change;
}

/** Where the account's own events go: its webhooks and, for an account that
 *  manages the server, a broker on the server's network. */
export function AutomationSection({ serverNetwork }: Readonly<{ serverNetwork: boolean }>) {
  const t = useT();
  const kept = useAutomation();

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('lights.automation')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {serverNetwork ? t('lights.automationHint') : t('lights.publicOnly')}
      </Text>
      <AutomationForm key={JSON.stringify(kept)} kept={kept} serverNetwork={serverNetwork} />
      <Rehearsal />
    </Section.Root>
  );
}

function AutomationForm({
  kept,
  serverNetwork,
}: Readonly<{ kept: Automation; serverNetwork: boolean }>) {
  const [draft, setDraft] = useState(() => draftOf(kept));
  const change: Change = (fields) => setDraft((was) => ({ ...was, ...fields }));

  return (
    <Surface elevated border="border" pad="none" px={22} py={20}>
      <Box gap={16}>
        <Webhooks draft={draft} change={change} serverNetwork={serverNetwork} />
        {serverNetwork ? <Broker draft={draft} change={change} kept={kept} /> : null}
        <NameTheTitle draft={draft} change={change} />
        <SaveAutomation draft={draft} kept={kept} />
      </Box>
    </Surface>
  );
}

function SaveAutomation({ draft, kept }: Readonly<{ draft: AutomationDraft; kept: Automation }>) {
  const t = useT();
  const save = useSetAutomation();

  return (
    <>
      <Box align="flex-start">
        <Button
          label={t('lights.save')}
          icon="device-floppy"
          variant="glass"
          size="sm"
          onPress={() => void save.run(changeOf(draft))}
          disabled={save.busy || unchanged(draft, kept)}
        />
      </Box>
      {save.error ? (
        <Text variant="meta" color="danger">
          {t(automationProblem(save.error))}
        </Text>
      ) : null}
    </>
  );
}

function Webhooks({
  draft,
  change,
  serverNetwork,
}: Readonly<DraftProps & { serverNetwork: boolean }>) {
  const t = useT();

  return (
    <>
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
      <Field.Root
        label={t('settings.webhookUrl')}
        value={draft.webhookUrl}
        onValueChange={(webhookUrl) => change({ webhookUrl })}
      >
        <Field.Input type="url" />
        <Field.Hint>{t('settings.webhookUrlHelp')}</Field.Hint>
      </Field.Root>
    </>
  );
}

function Broker({ draft, change, kept }: Readonly<DraftProps & { kept: Automation }>) {
  const t = useT();

  return (
    <>
      <Field.Root
        label={t('settings.mqttBroker')}
        value={draft.mqttBroker}
        onValueChange={(mqttBroker) => change({ mqttBroker })}
      >
        <Field.Input type="url" />
        <Field.Hint>{t('settings.mqttBrokerHelp')}</Field.Hint>
      </Field.Root>
      <Field.Root
        label={t('settings.mqttUser')}
        value={draft.mqttUser}
        onValueChange={(mqttUser) => change({ mqttUser })}
      />
      <BrokerPassword draft={draft} change={change} kept={kept} />
      <Field.Root
        label={t('settings.mqttTopic')}
        value={draft.mqttTopic}
        onValueChange={(mqttTopic) => change({ mqttTopic })}
      >
        <Field.Input placeholder="kroma" />
        <Field.Hint>{t('settings.mqttTopicHelp')}</Field.Hint>
      </Field.Root>
    </>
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

function NameTheTitle({ draft, change }: Readonly<DraftProps>) {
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

function Rehearsal() {
  const t = useT();
  const rehearse = useRehearse();
  const [deliveries, setDeliveries] = useState<readonly Delivery[]>();

  const send = async () => {
    setDeliveries(await rehearse.run());
  };

  return (
    <Box mt={16} align="flex-start">
      <Button
        label={rehearse.busy ? t('lights.rehearsing') : t('lights.rehearse')}
        icon="send"
        variant="glass"
        size="sm"
        onPress={() => void send()}
        disabled={rehearse.busy}
      />
      {deliveries ? <Deliveries deliveries={deliveries} /> : null}
    </Box>
  );
}

function destinationName(t: ReturnType<typeof useT>, to: string): string {
  if (to === 'home-assistant') {
    return t('lights.homeAssistant');
  }
  if (to === 'mqtt') {
    return t('lights.mqtt');
  }
  return t('lights.webhook');
}

function Deliveries({ deliveries }: Readonly<{ deliveries: readonly Delivery[] }>) {
  const t = useT();
  if (deliveries.length === 0) {
    return (
      <Text variant="meta" color="warning" mt={12}>
        {t('lights.noDestination')}
      </Text>
    );
  }
  return deliveries.map((delivery) => {
    const to = destinationName(t, delivery.to);
    return (
      <Text
        key={delivery.to}
        variant="meta"
        color={delivery.delivered ? 'success' : 'danger'}
        mt={12}
      >
        {delivery.delivered ? t('lights.delivered', { to }) : t('lights.undelivered', { to })}
      </Text>
    );
  });
}
