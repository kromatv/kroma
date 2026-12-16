import type { ElementRow, Treatment } from '@kromatv/client/pipeline';
import { useFormat, useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  Drawer,
  IconButton,
  Row,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { createCallable } from 'react-call';
import { Pill, PillDot } from '#admin/shared/pills/pill.component';
import { elementFacts, kindMeta, statusMeta } from '#admin/shared/pills/pipeline-meta';
import { ElementPoster } from '#admin/features/pipeline/pipeline-poster.component';

interface DrawerProps {
  el: ElementRow;
  busy: boolean;
  onReprocess: () => void;
  onRetryStage: (stage: string) => void;
}

/** One title's sheet: each treatment with its state and a button that runs it
 *  now, the episodes behind a series, and reprocessing the whole title. An
 *  open sheet follows the page's reloads through `PipelineDrawer.update`. */
export const PipelineDrawer = createCallable<Readonly<DrawerProps>>(
  ({ call, el, busy, onReprocess, onRetryStage }) => {
    const s = useStyles(sDefinition);
    const t = useT();
    const close = () => call.end();
    return (
      <Drawer.Root
        open={!call.ended}
        onClose={close}
        title={t('pipeline.elementSheet')}
        panelStyle={s.drawerFill}
      >
        <Drawer.Header>
          <Identity el={el} />
        </Drawer.Header>
        <Drawer.Panel>
          <Treatments el={el} busy={busy} onRetryStage={onRetryStage} />
          <EpisodeTally el={el} />
        </Drawer.Panel>
        <Drawer.Footer>
          <ReprocessAction busy={busy} onReprocess={onReprocess} />
        </Drawer.Footer>
      </Drawer.Root>
    );
  },
  400,
);

function ReprocessAction({
  busy,
  onReprocess,
}: Readonly<Pick<DrawerProps, 'busy' | 'onReprocess'>>) {
  const t = useT();
  return (
    <>
      <Button
        block
        icon="refresh"
        label={t('pipeline.reprocessElement')}
        onPress={onReprocess}
        loading={busy}
      />
      <Text variant="meta" color="textDim" textAlign="center" mt={10}>
        {t('pipeline.reprocessNote')}
      </Text>
    </>
  );
}

function Identity({ el }: Readonly<{ el: ElementRow }>) {
  const t = useT();
  const fmt = useFormat();
  const km = kindMeta(el.kind);
  return (
    <>
      <Row between mb={16}>
        <Text variant="overline" color="textDim">
          {t('pipeline.elementSheet')}
        </Text>
        <Drawer.Close />
      </Row>
      <Box row gap={16}>
        <ElementPoster el={el} width={70} height={104} />
        <Box minW={0} shrink={1} pt={4} align="flex-start">
          <Pill ink={km.color} bg={km.bg} variant="overline">
            {t(`pipeline.type.${km.typeKey}`)}
          </Pill>
          <Text variant="h2" accessibilityRole="header" mt={10}>
            {el.title}
          </Text>
          <Text variant="meta" color="textDim" mt={6}>
            {elementFacts(t, fmt, el)}
          </Text>
        </Box>
      </Box>
    </>
  );
}

interface TreatmentsProps {
  el: ElementRow;
  busy: boolean;
  onRetryStage: (stage: string) => void;
}

function Treatments({ el, busy, onRetryStage }: Readonly<TreatmentsProps>) {
  const t = useT();
  return (
    <>
      <Text variant="overline" color="textDim" mb={12}>
        {t('pipeline.treatments')}
      </Text>
      <Box gap={10}>
        {el.treatments.map((tr) => (
          <TreatmentCard key={tr.key} tr={tr} busy={busy} onRun={() => onRetryStage(tr.key)} />
        ))}
      </Box>
    </>
  );
}

interface CardProps {
  tr: Treatment;
  busy: boolean;
  onRun: () => void;
}

function TreatmentCard({ tr, busy, onRun }: Readonly<CardProps>) {
  const t = useT();
  const m = statusMeta(tr.status);
  const failed = tr.status === 'failed';
  return (
    <Box px={16} py={14} radius="xl" bg="surface1" border="tint/7">
      <Row between gap={12}>
        <Text variant="label" shrink={1}>
          {t(`pipeline.t.${tr.key}`)}
        </Text>
        <Row gap={8}>
          <Pill ink={m.color} bg={m.bg} leading={<PillDot tone={m.dot} pulse={m.pulse} />}>
            {t(`pipeline.st.${tr.status}`)}
          </Pill>
          <IconButton
            control="sm"
            icon="refresh"
            active={failed}
            label={failed ? t('pipeline.retryStage') : t('pipeline.runStage')}
            onPress={onRun}
            disabled={busy}
          />
        </Row>
      </Row>
      {failed && tr.error ? <StageError error={tr.error} /> : null}
    </Box>
  );
}

function StageError({ error }: Readonly<{ error: string }>) {
  return (
    <Box mt={10}>
      <Callout.Root tone="danger">
        <Callout.Title>{error}</Callout.Title>
      </Callout.Root>
    </Box>
  );
}

function EpisodeTally({ el }: Readonly<{ el: ElementRow }>) {
  const t = useT();
  const eps = el.epStats;
  if (el.kind !== 'series' || !eps) {
    return null;
  }
  return (
    <Box mt={20} px={16} py={14} radius="xl" bg="bg" border="tint/7">
      <Text variant="overline" color="textDim" mb={8}>
        {t('pipeline.epsAggregated')}
      </Text>
      <Text variant="meta" color="textMuted">
        {eps.episodes} {t('pipeline.episodesWord')} · {t('pipeline.t.probe')} {eps.probed}/
        {eps.episodes} · {t('pipeline.t.storyboard')} {eps.storyboarded}/{eps.episodes} ·{' '}
        {t('pipeline.t.markers')} {eps.markerSeasons}/{eps.seasons}
      </Text>
      <Text variant="meta" color="textDim" mt={6}>
        {t('pipeline.epsNote')}
      </Text>
    </Box>
  );
}

const sDefinition = styles({ drawerFill: { bg: 'bg' } });
