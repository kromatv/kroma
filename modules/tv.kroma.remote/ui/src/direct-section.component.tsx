import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Icon, Row, Section, Surface, Switch, Text } from '@kromatv/ui/kit';
import type { DirectState, DirectStatus } from './api.gen';

const SHOWN = {
  off: { tone: 'neutral', label: 'admin.remoteDisconnected', hint: null },
  httpsOff: {
    tone: 'warning',
    label: 'admin.remoteDirectHttpsOff',
    hint: 'admin.remoteDirectHttpsOffHint',
  },
  searching: {
    tone: 'warning',
    label: 'admin.remoteDirectSearching',
    hint: 'admin.remoteDirectSearchingHint',
  },
  noRouter: {
    tone: 'danger',
    label: 'admin.remoteDirectNoRouter',
    hint: 'admin.remoteDirectNoRouterHint',
  },
  open: {
    tone: 'success',
    label: 'admin.remoteDirectOpen',
    hint: 'admin.remoteDirectOpenHint',
  },
  taken: { tone: 'danger', label: 'admin.remoteDirectTaken', hint: 'admin.remoteDirectTakenHint' },
  refused: {
    tone: 'danger',
    label: 'admin.remoteDirectRefused',
    hint: 'admin.remoteDirectNoRouterHint',
  },
  unreachable: { tone: 'danger', label: 'admin.remoteDirectUnreachable', hint: null },
} as const satisfies Record<DirectState, unknown>;

interface DirectSectionProps {
  enabled: boolean;
  status: DirectStatus;
  onEnabledChange: (enabled: boolean) => void;
}

export function DirectSection({ enabled, status, onEnabledChange }: Readonly<DirectSectionProps>) {
  const t = useT();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.remoteDirect')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="textDim" mt={-8} mb={16}>
        {t('admin.remoteDirectHint')}
      </Text>
      <Surface elevated border="border" pad="none" px={22} py={20}>
        <DirectToggle enabled={enabled} onEnabledChange={onEnabledChange} />
        <DirectProgress status={status} />
      </Surface>
    </Section.Root>
  );
}

function DirectToggle({ enabled, onEnabledChange }: Readonly<Omit<DirectSectionProps, 'status'>>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Row shrink={1} minW={0} gap={14}>
        <Row center w={40} h={40} shrink={0} radius="md" bg="success/16">
          <Icon name="router" size={20} thickness={1.8} color="success" />
        </Row>
        <Box shrink={1} minW={0}>
          <Text variant="cardTitle">{t('admin.remoteDirectEnable')}</Text>
          <Text variant="meta" color="textDim" mt={2}>
            {t('admin.remoteDirectEnableHint')}
          </Text>
        </Box>
      </Row>
      <Switch
        checked={enabled}
        onCheckedChange={onEnabledChange}
        label={t('admin.remoteDirectEnable')}
      />
    </Row>
  );
}

function DirectProgress({ status }: Readonly<{ status: DirectStatus }>) {
  const t = useT();
  if (status.state === 'off') {
    return null;
  }
  return (
    <Box mt={16}>
      <Row wrap gapX={12} gapY={6}>
        <Badge tone={SHOWN[status.state].tone}>{t(SHOWN[status.state].label)}</Badge>
        {status.address ? (
          <Text variant="meta" color="textDim">
            {t('admin.remoteDirectAddress', { address: `https://${status.address}` })}
          </Text>
        ) : null}
      </Row>
      <DirectNotes status={status} />
    </Box>
  );
}

function DirectNotes({ status }: Readonly<{ status: DirectStatus }>) {
  const t = useT();
  const hint = SHOWN[status.state].hint;
  return (
    <>
      {hint ? (
        <Text variant="meta" color="textDim" mt={8}>
          {t(hint)}
        </Text>
      ) : null}
      {status.behindAnotherRouter ? (
        <Text variant="meta" color="danger" mt={8}>
          {t('admin.remoteDirectBehind')}
        </Text>
      ) : null}
      {status.detail ? (
        <Text variant="meta" color="textDim" mt={8}>
          {status.detail}
        </Text>
      ) : null}
    </>
  );
}
