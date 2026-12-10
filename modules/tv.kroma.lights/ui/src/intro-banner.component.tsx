import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Icon, Row, Text } from '@kromatv/ui/kit';
import { nextStep, type Setup } from './setup';

/** The welcome at the top of the page: what the lights do, and how far the
 *  account has come. */
export function IntroBanner({ setup }: Readonly<{ setup: Setup }>) {
  const t = useT();
  const step = nextStep(setup);

  return (
    <Row gap={20} p={24} mt={8} radius="xl" bg="accent/8" border="accent/24" align="center" wrap>
      <Row center w={64} h={64} shrink={0} radius="pill" bg="accent/16">
        <Icon name="bulb" size={32} thickness={1.6} color="accent" />
      </Row>
      <Box flex={1} gap={6} minW={220}>
        <Text variant="title">{t('lights.intro.title')}</Text>
        <Text color="textMuted">
          {step === null ? t('lights.intro.ready') : t('lights.intro.todo')}
        </Text>
      </Box>
      {step === null ? (
        <Badge tone="success" icon="check">
          {t('lights.ready')}
        </Badge>
      ) : (
        <Badge tone="warning">{t('lights.progress', { step })}</Badge>
      )}
    </Row>
  );
}
