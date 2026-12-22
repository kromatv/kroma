import { TABULAR, Table, useT } from '@kromatv/module-sdk';
import { Box, Img, Row, Text } from '@kromatv/ui/kit';
import { Link, useNavigate } from '@tanstack/react-router';
import type { CutoffEntry } from './judgement-schemas';
import { useQualityLabel } from './use-quality-label.hook';

const POSTER_W = 32;
const POSTER_H = 48;

const KIND_LABEL = {
  movie: { kind: 'acq.kindMovie', below: 'acq.belowOfFilms' },
  show: { kind: 'acq.kindShow', below: 'acq.belowOfEpisodes' },
} as const;

export function CutoffRow({ entry }: Readonly<{ entry: CutoffEntry }>) {
  const t = useT();
  const label = useQualityLabel();
  const navigate = useNavigate();
  const to = `/admin/monitoring/${entry.kind}/${entry.tmdbId}`;
  const { below, units } = entry;
  return (
    <Table.Row onPress={() => void navigate({ to })}>
      <Table.Cell>
        <CutoffTitle entry={entry} to={to} />
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="textDim" lines={1}>
          {entry.profileName}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="textDim" lines={1}>
          {entry.bestQuality ? label(entry.bestQuality) : t('common.none')}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text variant="meta" color="accentText" style={TABULAR} lines={2}>
          {t(KIND_LABEL[entry.kind].below, { count: below, units })}
        </Text>
      </Table.Cell>
    </Table.Row>
  );
}

function CutoffTitle({ entry, to }: Readonly<{ entry: CutoffEntry; to: string }>) {
  const t = useT();
  const kind = t(KIND_LABEL[entry.kind].kind);
  return (
    <Row gap={10} align="center">
      <Box w={POSTER_W} h={POSTER_H} shrink={0} radius={4} overflow="hidden" bg="tint/5">
        {entry.posterUrl ? <Img src={entry.posterUrl} fill /> : null}
      </Box>
      <Box minW={0} flex>
        <Link to={to}>
          <Text variant="meta" lines={1}>
            {entry.title}
          </Text>
        </Link>
        <Text variant="meta" color="textDim">
          {entry.year ? `${kind} · ${entry.year}` : kind}
        </Text>
      </Box>
    </Row>
  );
}
