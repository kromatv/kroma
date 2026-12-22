import { useT } from '@kromatv/module-sdk';
import { Box, Icon, Row, Section, Surface, Switch, Text } from '@kromatv/ui/kit';
import type { DirectStatus } from './api.gen';
import { DirectProgress } from './direct-progress.component';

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
      <Text variant="meta" color="textDim" mt={-8} mb={8}>
        {t('admin.remoteDirectHint')}
      </Text>
      <Text variant="meta" color="textDim" mb={16}>
        {t('admin.remoteDirectCertificate')}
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
