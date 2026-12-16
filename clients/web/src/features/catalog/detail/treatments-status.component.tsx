import type { Treatment } from '@kromatv/client/pipeline';
import { useT } from '@kromatv/ui';
import { Box, Icon, type IconName, Spinner, Text } from '@kromatv/ui/kit';

import { isBusy } from '#web/features/catalog/detail/use-treatments.hook';

type Look = Readonly<{ icon: IconName; ink: string; spin?: boolean }>;

const MISSING: Look = { icon: 'circle', ink: 'white/25' };

const STATUS = new Map<string, Look>([
  ['done', { icon: 'circle-check-filled', ink: 'success' }],
  ['running', { icon: 'loader-2', ink: 'accent', spin: true }],
  ['pending', { icon: 'loader-2', ink: 'accent/70' }],
  ['failed', { icon: 'alert-triangle-filled', ink: 'danger' }],
  ['missing', MISSING],
]);

function StatusGlyph({ status, size }: Readonly<{ status: string; size: number }>) {
  const meta = STATUS.get(status) ?? MISSING;
  if (meta.spin) {
    return <Spinner size={size} color={meta.ink} />;
  }
  return <Icon name={meta.icon} size={size} color={meta.ink} />;
}

type Treatments = Readonly<{ treatments: readonly Treatment[] }>;

const SUMMARY_WIDTH = 248;

function TreatmentCell({ treatment }: Readonly<{ treatment: Treatment }>) {
  const t = useT();
  const { status, error } = treatment;
  const word = t(`pipeline.st.${status}`);
  return (
    <Box w="50%" pe={8} gap={2}>
      <Box row align="center" gap={6}>
        <StatusGlyph status={status} size={14} />
        <Text variant="meta" color="white/80" lines={1}>
          {t(`pipeline.t.${treatment.key}`)}
        </Text>
      </Box>
      {status === 'done' ? null : (
        <Text variant="meta" color={status === 'failed' ? 'danger' : 'textDim'} lines={2} ms={20}>
          {error ? `${word} · ${error}` : word}
        </Text>
      )}
    </Box>
  );
}

const CUE_SIZE = 22;

const CUE_GLYPH = 14;

function cueStatus(treatments: readonly Treatment[]): 'failed' | 'running' | null {
  if (treatments.some((one) => one.status === 'failed')) {
    return 'failed';
  }
  return treatments.some(isBusy) ? 'running' : null;
}

/** The small pill a button wears while the pipeline still works on a title, or
 * failed one of its treatments: a spinner or a warning on a raised surface, so
 * it reads over artwork. Nothing once every treatment is settled. */
export function TreatmentsCue({ treatments }: Treatments) {
  const status = cueStatus(treatments);
  if (!status) {
    return null;
  }
  return (
    <Box
      w={CUE_SIZE}
      h={CUE_SIZE}
      center
      radius="pill"
      bg="surface2"
      border="borderStrong"
      shadow="card"
    >
      <StatusGlyph status={status} size={CUE_GLYPH} />
    </Box>
  );
}

/** Every treatment of a title with its status, under a heading, two to a row.
 * One that is not done says so in words, and a failed one adds its error. */
export function TreatmentsSummary({ treatments }: Treatments) {
  const t = useT();
  return (
    <Box w={SUMMARY_WIDTH} gap={8} pb={4}>
      <Text variant="overline" color="textDim">
        {t('pipeline.treatments')}
      </Text>
      <Box row wrap gapY={8}>
        {treatments.map((treatment) => (
          <TreatmentCell key={treatment.key} treatment={treatment} />
        ))}
      </Box>
    </Box>
  );
}
