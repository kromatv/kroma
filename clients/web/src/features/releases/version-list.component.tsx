import type { Release } from '@kromatv/client/releases';
import { useLocale, useT } from '@kromatv/ui';
import { Badge, Box, Focusable, Row, sv, Text } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { formatReleaseDate } from '#web/features/releases/release-model';

const entry = sv({
  base: {
    row: true,
    align: 'flex-start',
    gap: 10,
    px: 10,
    py: 9,
    radius: 'sm',
    ':hover': { bg: 'tint/5' },
  },
  variants: {
    selected: { true: { bg: 'tint/8', ':hover': { bg: 'tint/8' } }, false: {} },
  },
  defaults: { selected: false },
});

interface VersionListProps {
  releases: readonly Release[];
  current: string;
  selected: string;
  onSelect: (version: string) => void;
  horizontal: boolean;
}

export function VersionList({ horizontal, ...versions }: Readonly<VersionListProps>) {
  if (horizontal) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row role="tablist" gap={8}>
          <VersionEntries {...versions} />
        </Row>
      </ScrollView>
    );
  }
  return (
    <Box role="tablist" w={220} shrink={0} gap={2}>
      <VersionEntries {...versions} />
    </Box>
  );
}

function VersionEntries({
  releases,
  current,
  selected,
  onSelect,
}: Readonly<Omit<VersionListProps, 'horizontal'>>) {
  const t = useT();
  return releases.map(({ version, date }) => (
    <Focusable
      key={version}
      sv={entry}
      vars={{ selected: version === selected }}
      role="tab"
      selected={version === selected}
      onPress={() => onSelect(version)}
    >
      <Box w={7} h={7} mt={6} radius="pill" bg={version === current ? 'accent' : 'glyphDim'} />
      <Box gap={2}>
        <Row gap={8}>
          <Text variant="meta" color={version === selected ? 'text' : 'textMuted'}>
            {version}
          </Text>
          {version === current ? <Badge tone="success">{t('releases.current')}</Badge> : null}
        </Row>
        <ReleaseDay date={date} />
      </Box>
    </Focusable>
  ));
}

function ReleaseDay({ date }: Readonly<Pick<Release, 'date'>>) {
  const day = formatReleaseDate(date, useLocale(), 'medium');
  return day ? (
    <Text variant="meta" color="textDim">
      {day}
    </Text>
  ) : null;
}
