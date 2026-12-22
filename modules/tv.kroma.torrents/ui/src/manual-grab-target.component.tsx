import { useT } from '@kromatv/module-sdk';
import { Badge, Box, Button, Callout, Row, Spinner, Surface, Text } from '@kromatv/ui/kit';
import { type GrabTarget, numberIn } from './grab-target';
import { detect } from './manual-grab-content';
import { ManualShape } from './manual-grab-shape.component';
import { titleLine } from './title-line';
import { TitlePicker } from './title-picker.component';
import type { TorrentReading } from './use-torrent-reading.hook';

interface TargetStepProps {
  releaseTitle: string;
  target: GrabTarget;
  onTargetChange: (next: GrabTarget) => void;
  reading: TorrentReading;
  onRetry: () => void;
}

/** Step two of a manual add: which title the release is for, and what it covers
 *  when its files do not say. */
export function TargetStep({
  releaseTitle,
  target,
  onTargetChange,
  reading,
  onRetry,
}: Readonly<TargetStepProps>) {
  const change = (patch: Partial<GrabTarget>) => onTargetChange({ ...target, ...patch });
  const detected = reading.analysis ? detect(reading.analysis) : null;
  return (
    <Box gap={14}>
      <ReadingStatus reading={reading} onRetry={onRetry} />
      {target.tmdbId ? (
        <LinkedTitle title={titleLine(target)} onUnlink={() => change({ tmdbId: null })} />
      ) : (
        <TitlePicker
          initialQuery={target.title || releaseTitle}
          kind={target.kind}
          year={numberIn(target.year)}
          onPick={({ tmdbId, title, year }) =>
            change({ tmdbId, title, year: year ? String(year) : '' })
          }
        />
      )}
      {detected ? null : <ManualShape target={target} onChange={change} />}
    </Box>
  );
}

function LinkedTitle({ title, onUnlink }: Readonly<{ title: string; onUnlink: () => void }>) {
  const t = useT();
  return (
    <Surface radius="xl" border="border" p={12}>
      <Row between gap={12} align="center">
        <Row gap={8} shrink={1} minW={0}>
          <Badge tone="success">{t('manual.linked')}</Badge>
          <Text variant="label" lines={1} shrink={1} minW={0}>
            {title}
          </Text>
        </Row>
        <Button variant="ghost" size="sm" icon="x" label={t('manual.unlink')} onPress={onUnlink} />
      </Row>
    </Surface>
  );
}

function ReadingStatus({
  reading,
  onRetry,
}: Readonly<{ reading: TorrentReading; onRetry: () => void }>) {
  const t = useT();
  if (reading.analyzing) {
    return (
      <Row gap={8} align="center">
        <Spinner size={14} />
        <Text variant="meta" color="text/50">
          {t('manual.analyzing')}
        </Text>
      </Row>
    );
  }
  if (!reading.error) {
    return null;
  }
  return (
    <Callout.Root size="sm" tone="accent" icon="alert-triangle">
      <Callout.Title>{t('manual.contentUnknown')}</Callout.Title>
      <Callout.Actions>
        <Button variant="glass" size="sm" label={t('manual.analyze')} onPress={onRetry} />
      </Callout.Actions>
    </Callout.Root>
  );
}
