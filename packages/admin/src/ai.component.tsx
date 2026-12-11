import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  EmptyState,
  Icon,
  PageHeader,
  Row,
  Section,
  Surface,
  Switch,
  Text,
} from '@kromatv/ui/kit';
import type { MessageKey } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import { type AiDraft, useAiDraft } from '#admin/ai-config.hook';
import type { AiConfig } from '#admin/ai-config';
import { ProviderCard } from '#admin/ai-provider-card.component';

const STATUS: Readonly<Record<'on' | 'off', { tone: 'warning' | 'neutral'; key: MessageKey }>> = {
  on: { tone: 'warning', key: 'admin.aiStatusOn' },
  off: { tone: 'neutral', key: 'admin.aiStatusOff' },
};

function AiHeader({ enabled }: Readonly<{ enabled: boolean }>) {
  const t = useT();
  const status = STATUS[enabled ? 'on' : 'off'];
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('admin.aiTitle')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('admin.aiSub')}</PageHeader.Subtitle>
      <PageHeader.Actions>
        <Badge tone={status.tone}>{t(status.key)}</Badge>
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}

function EnableText() {
  const t = useT();
  return (
    <Box grow={1} shrink={1} minW={0}>
      <Text variant="label">{t('admin.aiEnabled')}</Text>
      <Text variant="meta" color="textDim" mt={2}>
        {t('admin.aiEnabledHint')}
      </Text>
    </Box>
  );
}

function EnableCard({ draft, config }: Readonly<{ draft: AiDraft; config: AiConfig }>) {
  const t = useT();
  return (
    <Surface
      elevated
      pad="none"
      radius="xl"
      border="border"
      row
      align="center"
      gap={16}
      px={22}
      py={18}
      mt={24}
    >
      <Row center w={40} h={40} shrink={0} radius="xs" bg="accentSoft">
        <Icon name="sparkles" size={20} thickness={1.8} color="accentText" />
      </Row>
      <EnableText />
      <Switch
        checked={config.enabled}
        onCheckedChange={draft.setEnabled}
        label={t('admin.aiEnabled')}
      />
    </Surface>
  );
}

interface ListProps {
  draft: AiDraft;
  config: AiConfig;
  add: ReactNode;
}

function ProviderList({ draft, config, add }: Readonly<ListProps>) {
  const t = useT();
  if (config.providers.length === 0) {
    return (
      <EmptyState.Root icon="sparkles">
        <EmptyState.Title>{t('admin.aiNoProviders')}</EmptyState.Title>
        <EmptyState.Actions>{add}</EmptyState.Actions>
      </EmptyState.Root>
    );
  }
  return (
    <Box gap={12}>
      {config.providers.map((row) => (
        <ProviderCard key={row.key} row={row} draft={draft} />
      ))}
    </Box>
  );
}

function SaveRow({ draft, config }: Readonly<{ draft: AiDraft; config: AiConfig }>) {
  const t = useT();
  return (
    <Row wrap gap={12} mt={24}>
      <Button
        label={draft.busy ? t('admin.aiSaving') : t('common.save')}
        icon="device-floppy"
        variant="primary"
        onPress={() => void draft.save(config)}
        disabled={draft.busy}
      />
      {draft.saved ? (
        <Text variant="meta" color="success">
          {t('admin.aiSaved')}
        </Text>
      ) : null}
      {draft.error ? (
        <Text variant="meta" color="danger">
          {draft.error}
        </Text>
      ) : null}
    </Row>
  );
}

function ProvidersSection({ draft, config }: Readonly<{ draft: AiDraft; config: AiConfig }>) {
  const t = useT();
  const add = (
    <Button
      variant="glass"
      size="sm"
      icon="plus"
      label={t('admin.aiAddProvider')}
      onPress={draft.add}
    />
  );
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.aiProviders')}</Section.Title>
        <Section.Actions>{add}</Section.Actions>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('admin.aiProvidersHint')}
      </Text>
      <ProviderList draft={draft} config={config} add={add} />
    </Section.Root>
  );
}

/** The AI settings: whether the server uses a language model, and the
 *  providers it can reach one through, with the default among them. */
export function AiScreen() {
  const allowed = useCap('settings.manage');
  const draft = useAiDraft({ load: allowed });
  if (!allowed) {
    return <Denied />;
  }
  const { config } = draft;
  return config ? (
    <>
      <AiHeader enabled={config.enabled} />
      <EnableCard draft={draft} config={config} />
      <ProvidersSection draft={draft} config={config} />
      <SaveRow draft={draft} config={config} />
    </>
  ) : null;
}
