import { useT } from '@kromatv/module-sdk';
import { Box, Button, Divider, IconWell, Row, Surface, Text } from '@kromatv/ui/kit';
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
import { Broker, type DraftProps, NameTheTitle, Webhooks } from './automation-fields.component';
import { GlyphMark, Heading } from './heading.component';

/** Where the account's own events go: its webhooks and, for an account that
 *  manages the server, a broker on the server's network. Folded away until
 *  asked for: most homes only need the lights. */
export function AutomationSection({ serverNetwork }: Readonly<{ serverNetwork: boolean }>) {
  const t = useT();
  const kept = useAutomation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Heading
        mark={<GlyphMark name="smart-home" />}
        title={t('lights.automation')}
        hint={serverNetwork ? t('lights.automationHint') : t('lights.publicOnly')}
      />
      <Surface elevated pad="none" px={20} py={16}>
        <Summary kept={kept} open={open} onToggle={() => setOpen(!open)} />
        {open ? (
          <>
            <Divider spacing={16} />
            <AutomationForm key={JSON.stringify(kept)} kept={kept} serverNetwork={serverNetwork} />
          </>
        ) : null}
      </Surface>
    </>
  );
}

function Summary({
  kept,
  open,
  onToggle,
}: Readonly<{ kept: Automation; open: boolean; onToggle: () => void }>) {
  const t = useT();

  return (
    <Row gap={16} align="center" wrap>
      <IconWell name="webhook" tone={destinationsOf(kept).length > 0 ? 'success' : 'neutral'} />
      <Box flex={1} minW={180}>
        <Text variant="cardTitle">{destinationsText(t, kept)}</Text>
      </Box>
      <Button
        label={open ? t('lights.automationClose') : t('lights.automationOpen')}
        icon={open ? 'chevron-up' : 'adjustments-horizontal'}
        variant="glass"
        size="sm"
        onPress={onToggle}
      />
    </Row>
  );
}

function destinationsOf(kept: Automation) {
  const set = [
    { name: 'lights.homeAssistant', url: kept.homeAssistantUrl },
    { name: 'lights.otherWebhook', url: kept.webhookUrl },
    { name: 'lights.mqttTitle', url: kept.mqttBroker },
  ] as const;
  return set.flatMap((destination) => (destination.url ? [destination.name] : []));
}

function destinationsText(t: ReturnType<typeof useT>, kept: Automation): string {
  const names = destinationsOf(kept).map((name) => t(name));
  return names.length === 0
    ? t('lights.automationNone')
    : t('lights.automationSet', { names: names.join(', ') });
}

function AutomationForm({
  kept,
  serverNetwork,
}: Readonly<{ kept: Automation; serverNetwork: boolean }>) {
  const [draft, setDraft] = useState(() => draftOf(kept));
  const change: DraftProps['change'] = (fields) => setDraft((was) => ({ ...was, ...fields }));

  return (
    <Box gap={24} pt={20}>
      <Webhooks draft={draft} change={change} serverNetwork={serverNetwork} />
      {serverNetwork ? <Broker draft={draft} change={change} kept={kept} /> : null}
      <NameTheTitle draft={draft} change={change} />
      <Divider />
      <Actions draft={draft} kept={kept} />
    </Box>
  );
}

function Actions({ draft, kept }: Readonly<{ draft: AutomationDraft; kept: Automation }>) {
  const t = useT();
  const save = useSetAutomation();

  return (
    <Box gap={12}>
      <Row gap={12} wrap>
        <Button
          label={t('lights.save')}
          icon="device-floppy"
          onPress={() => void save.run(changeOf(draft))}
          disabled={save.busy || unchanged(draft, kept)}
        />
        <Rehearsal />
      </Row>
      {save.error ? (
        <Text variant="meta" color="danger">
          {t(automationProblem(save.error))}
        </Text>
      ) : null}
    </Box>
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
    <>
      <Button
        label={rehearse.busy ? t('lights.rehearsing') : t('lights.rehearse')}
        icon="send"
        variant="ghost"
        onPress={() => void send()}
        disabled={rehearse.busy}
      />
      {deliveries ? <Deliveries deliveries={deliveries} /> : null}
    </>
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
      <Box w="100%">
        <Text variant="meta" color="accentText">
          {t('lights.noDestination')}
        </Text>
      </Box>
    );
  }
  return (
    <Box w="100%" gap={6}>
      {deliveries.map((delivery) => {
        const to = destinationName(t, delivery.to);
        return (
          <Text key={delivery.to} variant="meta" color={delivery.delivered ? 'success' : 'danger'}>
            {delivery.delivered ? t('lights.delivered', { to }) : t('lights.undelivered', { to })}
          </Text>
        );
      })}
    </Box>
  );
}
