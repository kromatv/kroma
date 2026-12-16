import type { DiscoverEntry } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import { Button, Chip, Icon, ListRow, Row, Text } from '@kromatv/ui/kit';
import { PosterArt } from '#admin/shared/titles/poster-art.component';

const STARS = [0, 1, 2, 3, 4];

interface ResultProps {
  entry: DiscoverEntry;
  requestId: string | null;
  busy: boolean;
  onPick: () => void;
}

function ResultFacts({ entry }: Readonly<{ entry: DiscoverEntry }>) {
  const t = useT();
  const kind = t(entry.kind === 'show' ? 'pipeline.type.show' : 'pipeline.type.movie');
  const facts = [entry.year ? String(entry.year) : null, kind].filter(Boolean).join(' · ');
  return (
    <Row gap={8} align="center" wrap>
      {entry.rating ? <Stars rating={entry.rating} /> : null}
      <Text variant="meta" color="textDim">
        {facts}
      </Text>
    </Row>
  );
}

function ResultAction({ entry, requestId, busy, onPick }: Readonly<ResultProps>) {
  const t = useT();
  const status = statusOf(entry, requestId);
  return (
    <Row gap={8} align="center" shrink={0}>
      {status ? <Chip size="sm" dot={status.dot} label={t(status.label)} /> : null}
      <Button
        size="sm"
        variant={status ? 'ghost' : 'primary'}
        icon={status ? 'external-link' : 'plus'}
        label={t(status ? 'requests.newRequestOpen' : 'requests.newRequestAsk')}
        onPress={onPick}
        loading={busy}
      />
    </Row>
  );
}

export function RequestResultRow(props: Readonly<ResultProps>) {
  const { entry } = props;
  return (
    <ListRow.Root chevron={false} label={entry.title}>
      <ListRow.Leading>
        <PosterArt url={entry.posterUrl} title={entry.title} w={52} h={76} radius="sm" />
      </ListRow.Leading>
      <ListRow.Label>{entry.title}</ListRow.Label>
      <ResultFacts entry={entry} />
      {entry.overview ? <ListRow.Hint>{entry.overview}</ListRow.Hint> : null}
      <ListRow.Trailing shrink>
        <ResultAction {...props} />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function Stars({ rating }: Readonly<{ rating: number }>) {
  const outOfFive = rating / 2;
  return (
    <Row gap={1} align="center" shrink={0}>
      {STARS.map((at) => (
        <Icon key={at} name={starGlyph(outOfFive - at)} size={11} color={starInk(outOfFive - at)} />
      ))}
      <Text variant="meta" color="textDim" ms={4}>
        {rating.toFixed(1)}
      </Text>
    </Row>
  );
}

function starGlyph(filled: number): 'star-filled' | 'star-half-filled' | 'star' {
  if (filled >= 0.75) {
    return 'star-filled';
  }
  return filled >= 0.25 ? 'star-half-filled' : 'star';
}

function starInk(filled: number): 'accent' | 'text/20' {
  return filled >= 0.25 ? 'accent' : 'text/20';
}

function statusOf(entry: DiscoverEntry, requestId: string | null) {
  if (requestId) {
    return { dot: 'accent', label: 'requests.newRequestExisting' } as const;
  }
  return entry.inLibrary ? ({ dot: 'success', label: 'requests.stateOnDisk' } as const) : null;
}
