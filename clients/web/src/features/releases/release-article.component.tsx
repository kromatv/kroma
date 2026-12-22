import type { Release } from '@kromatv/client/releases';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Callout, Icon, type IconName, Row, Section, Text } from '@kromatv/ui/kit';
import { HighlightGrid } from '#web/features/releases/highlight-grid.component';
import { formatReleaseDate, releaseCounts } from '#web/features/releases/release-model';

export function ReleaseArticle({ release }: Readonly<{ release: Release }>) {
  const t = useT();
  return (
    <Box gap={28}>
      <ReleaseHeading release={release} />
      <OwnerAction lines={release.action} />
      <HighlightGrid highlights={release.highlights} />
      <NoteList title={t('releases.fixed')} icon="check" ink="success" lines={release.fixed} />
      <NoteList title={t('releases.owner')} icon="server" ink="glyph" lines={release.owner} />
    </Box>
  );
}

function ReleaseHeading({ release }: Readonly<{ release: Release }>) {
  const t = useT();
  const date = formatReleaseDate(release.date, useLocale(), 'long');
  const counts = releaseCounts(release).map(({ key, count }) => t(key, { count }));
  return (
    <Box gap={10}>
      {date ? (
        <Text variant="overline" color="accentText">
          {date}
        </Text>
      ) : null}
      <Row wrap gap={14} align="baseline">
        <Text variant="heading" accessibilityRole="header">
          {t('releases.version', { version: release.version })}
        </Text>
        {counts.length > 0 ? (
          <Text variant="meta" color="textDim">
            {counts.join(' · ')}
          </Text>
        ) : null}
      </Row>
    </Box>
  );
}

function OwnerAction({ lines }: Readonly<{ lines: readonly string[] }>) {
  const t = useT();
  if (lines.length === 0) {
    return null;
  }
  return (
    <Callout.Root tone="accent" icon="info-circle">
      <Callout.Title>{t('releases.action')}</Callout.Title>
      {lines.map((line) => (
        <Callout.Detail key={line}>{line}</Callout.Detail>
      ))}
    </Callout.Root>
  );
}

interface NoteListProps {
  title: string;
  icon: IconName;
  ink: 'success' | 'glyph';
  lines: readonly string[];
}

function NoteList({ title, icon, ink, lines }: Readonly<NoteListProps>) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <Section.Root gap={12}>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
      </Section.Header>
      {lines.map((line) => (
        <Row key={line} align="flex-start" gap={12}>
          <Box pt={4}>
            <Icon name={icon} size={16} thickness={2} color={ink} />
          </Box>
          <Box flex minW={0}>
            <Text variant="body" color="text/85">
              {line}
            </Text>
          </Box>
        </Row>
      ))}
    </Section.Root>
  );
}
