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

type TextName = Exclude<keyof AutomationDraft, 'sendTitle'>;

function textChange(name: TextName, value: string): Partial<AutomationDraft> {
  const fields: Partial<AutomationDraft> = {};
  fields[name] = value;
  return fields;
}

function DraftField({
  name,
  label,
  form,
  children,
}: Readonly<{ name: TextName; label: string; form: DraftProps; children?: ReactNode }>) {
  return (
    <Field.Root
      label={label}
      value={form.draft[name]}
      onValueChange={(value) => form.change(textChange(name, value))}
    >
      {children}
    </Field.Root>
  );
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
  const t = useT();
  const form = { draft, change };
  const help = serverNetwork ? 'settings.homeAssistantUrlHelp' : 'lights.homeAssistantPublicHelp';

  return (
    <>
      <Group icon="smart-home" title={t('lights.homeAssistant')}>
        <DraftField name="homeAssistantUrl" label={t('settings.homeAssistantUrl')} form={form}>
          <Field.Input type="url" />
          <Field.Hint>{t(help)}</Field.Hint>
        </DraftField>
      </Group>
      <Group icon="webhook" title={t('lights.otherWebhook')}>
        <DraftField name="webhookUrl" label={t('settings.webhookUrl')} form={form}>
          <Field.Input type="url" />
          <Field.Hint>{t('settings.webhookUrlHelp')}</Field.Hint>
        </DraftField>
      </Group>
    </>
  );
}

/** A broker on the server's network, its account and the start of its topics. */
export function Broker({ draft, change, kept }: Readonly<DraftProps & { kept: Automation }>) {
  const t = useT();
  const form = { draft, change };

  return (
    <Group icon="broadcast" title={t('lights.mqttTitle')}>
      <DraftField name="mqttBroker" label={t('settings.mqttBroker')} form={form}>
        <Field.Input type="url" />
        <Field.Hint>{t('settings.mqttBrokerHelp')}</Field.Hint>
      </DraftField>
      <Row gap={12} wrap>
        <Box flex={1} minW={200}>
          <DraftField name="mqttUser" label={t('settings.mqttUser')} form={form} />
        </Box>
        <Box flex={1} minW={200}>
          <DraftField name="mqttPassword" label={t('settings.mqttPassword')} form={form}>
            <Field.Input type="password" />
            {kept.mqttPasswordSet ? <Field.Hint>{t('lights.passwordKept')}</Field.Hint> : null}
          </DraftField>
        </Box>
      </Row>
      <DraftField name="mqttTopic" label={t('settings.mqttTopic')} form={form}>
        <Field.Input placeholder="kroma" />
        <Field.Hint>{t('settings.mqttTopicHelp')}</Field.Hint>
      </DraftField>
    </Group>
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
