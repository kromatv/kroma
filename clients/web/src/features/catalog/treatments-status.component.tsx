import { ItemId, ShowId } from '@kromatv/client/media';
import type { Treatment } from '@kromatv/client/pipeline';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, type IconName, Popover, Spinner, Text } from '@kromatv/ui/kit';
import { useState } from 'react';

import { useAuth } from '#web/shared/lib/auth';
import { useLater } from '#web/shared/lib/use-later.hook';

type Props = Readonly<{
  kind: 'item' | 'show';
  id: string;
  treatments: readonly Treatment[];
  onChanged: () => void;
}>;

type Look = Readonly<{ icon: IconName; ink: string; spin?: boolean }>;

const MISSING: Look = { icon: 'circle', ink: 'white/25' };

const STATUS = new Map<string, Look>([
  ['done', { icon: 'circle-check-filled', ink: 'success' }],
  ['running', { icon: 'loader-2', ink: 'accent', spin: true }],
  ['pending', { icon: 'loader-2', ink: 'accent/70' }],
  ['failed', { icon: 'alert-triangle-filled', ink: 'danger' }],
  ['missing', MISSING],
]);

const GLYPH = 12;

function StatusGlyph({ status, size }: Readonly<{ status: string; size: number }>) {
  const meta = STATUS.get(status) ?? MISSING;
  if (meta.spin) {
    return <Spinner size={size} color={meta.ink} />;
  }
  return <Icon name={meta.icon} size={size} color={meta.ink} />;
}

function useReprocess({ kind, id, onChanged }: Props) {
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const later = useLater();
  const reprocess = () => {
    setBusy(true);
    client.pipeline
      .reprocessSubject(kind, kind === 'show' ? ShowId.parse(id) : ItemId.parse(id))
      .then(onChanged)
      .catch(() => {})
      .finally(() => later(() => setBusy(false), 1500));
  };
  return { busy, reprocess };
}

function TreatmentRow({ treatment }: Readonly<{ treatment: Treatment }>) {
  const t = useT();
  return (
    <Box gap={2}>
      <Box row align="center" gap={10}>
        <StatusGlyph status={treatment.status} size={16} />
        <Box flex>
          <Text variant="meta" color="white/80">
            {t(`pipeline.t.${treatment.key}`)}
          </Text>
        </Box>
        <Text variant="meta" color="white/45">
          {t(`pipeline.st.${treatment.status}`)}
        </Text>
      </Box>
      {treatment.error ? (
        <Text variant="meta" color="danger" lines={2} ms={26}>
          {treatment.error}
        </Text>
      ) : null}
    </Box>
  );
}

function StatusGlyphs({ treatments }: Readonly<{ treatments: readonly Treatment[] }>) {
  return (
    <Box row align="center" gap={3}>
      {treatments.map((treatment) => (
        <StatusGlyph key={treatment.key} status={treatment.status} size={GLYPH} />
      ))}
    </Box>
  );
}

function TreatmentList({ treatments }: Readonly<{ treatments: readonly Treatment[] }>) {
  return (
    <Box gap={10}>
      {treatments.map((treatment) => (
        <TreatmentRow key={treatment.key} treatment={treatment} />
      ))}
    </Box>
  );
}

/** How far the pipeline has come with a title, as one glyph per treatment on a
 * button whose popup names each one and offers to reprocess the title.
 * `onChanged` runs once a reprocess is under way. */
export function TreatmentsStatus(props: Props) {
  const t = useT();
  const { busy, reprocess } = useReprocess(props);
  const label = t('pipeline.treatments');
  return (
    <Popover.Root label={label}>
      <Popover.Trigger variant="glass" size="sm" label={label} iconRight="chevron-down">
        <StatusGlyphs treatments={props.treatments} />
      </Popover.Trigger>
      <Popover.Popup align="start" width={260}>
        <Popover.Header>
          <Popover.Title>{label}</Popover.Title>
        </Popover.Header>
        <TreatmentList treatments={props.treatments} />
        <Button
          variant="glass"
          size="sm"
          icon="refresh"
          label={t('pipeline.reprocessBtn')}
          loading={busy}
          onPress={reprocess}
        />
      </Popover.Popup>
    </Popover.Root>
  );
}
