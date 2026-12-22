import { useT } from '@kromatv/module-sdk';
import { Box, Row, Text } from '@kromatv/ui/kit';
import type { CSSProperties } from 'react';
import type { SampleNames } from './api.gen';

const PATH: CSSProperties = {
  minWidth: 0,
  overflowWrap: 'anywhere',
  font: 'var(--type-meta)',
  fontFamily: 'var(--font-mono)',
  color: 'var(--kroma-info)',
};

export function NamingSample({ sample }: Readonly<{ sample: SampleNames }>) {
  const t = useT();
  return (
    <Box mt={20} radius="xl" border="tint/7" bg="bg" p={16}>
      <Text variant="overline" color="textDim" mb={8}>
        {t('naming.preview')}
      </Text>
      <SampleLine label={t('naming.exMovie')} path={sample.movie} />
      <SampleLine label={t('naming.exEpisode')} path={sample.episode} />
    </Box>
  );
}

function SampleLine({ label, path }: Readonly<{ label: string; path: string }>) {
  return (
    <Row align="baseline" gap={8} py={2}>
      <Text variant="meta" color="textDim" w={64} shrink={0}>
        {label}
      </Text>
      <code style={PATH}>{path}</code>
    </Row>
  );
}
