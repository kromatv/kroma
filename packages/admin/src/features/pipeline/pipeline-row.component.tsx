import type { ElementRow, Treatment } from '@kromatv/client/pipeline';
import type { Translate } from '@kromatv/i18n';
import { Table } from '@kromatv/module-sdk';
import { type Format, useFormat, useT } from '@kromatv/ui';
import { Box, type ColorValue, Icon, Row, Spinner, Text, Tooltip } from '@kromatv/ui/kit';
import { Pill, PillDot } from '#admin/shared/pills/pill.component';
import { elementFacts, kindMeta, overallMeta, statusMeta } from '#admin/shared/pills/pipeline-meta';
import { ElementPoster } from '#admin/features/pipeline/pipeline-poster.component';

interface RowProps {
  el: ElementRow;
  onOpen: () => void;
  onReprocess: () => void;
}

/** One title in the pipeline table: its poster, kind and state line, the dots
 *  of its treatments, its overall state and a reprocess shortcut. A press on
 *  the row opens it. */
export function ElementRowView({ el, onOpen, onReprocess }: Readonly<RowProps>) {
  const t = useT();
  const om = overallMeta(el.overall);
  return (
    <Table.Row onPress={onOpen}>
      <ElementCell el={el} />
      <FlowDots treatments={el.treatments} />
      <Table.Cell>
        <Pill ink={om.color} bg={om.bg} leading={<PillDot tone={om.dot} pulse={om.pulse} />}>
          {t(`pipeline.overall.${el.overall}`)}
        </Pill>
      </Table.Cell>
      <Table.Cell row justify="flex-end">
        <Table.Action
          tone="accent"
          icon="refresh"
          label={t('pipeline.reprocessItem')}
          onPress={onReprocess}
        />
      </Table.Cell>
    </Table.Row>
  );
}

function stagesIn(t: Translate, el: ElementRow, status: string): string {
  return el.treatments
    .filter((x) => x.status === status)
    .map((x) => t(`pipeline.t.${x.key}`))
    .join(', ');
}

function stateLine(t: Translate, fmt: Format, el: ElementRow): { text: string; color: ColorValue } {
  if (el.overall === 'failed') {
    return {
      text: t('pipeline.failedStages', { names: stagesIn(t, el, 'failed') }),
      color: 'dangerHover',
    };
  }
  if (el.overall === 'running') {
    return {
      text: t('pipeline.runningStages', { names: stagesIn(t, el, 'running') }),
      color: 'text/60',
    };
  }
  return { text: elementFacts(t, fmt, el), color: 'text/50' };
}

function ElementCell({ el }: Readonly<{ el: ElementRow }>) {
  const t = useT();
  const fmt = useFormat();
  const km = kindMeta(el.kind);
  const line = stateLine(t, fmt, el);
  return (
    <Table.Cell row gap={14}>
      <ElementPoster el={el} width={32} height={46} />
      <Box flex minW={0}>
        <Text variant="label" lines={1}>
          {el.title}
        </Text>
        <Row gap={8} align="center" mt={3} minW={0}>
          <Pill ink={km.color} bg={km.bg} variant="overline">
            {t(`pipeline.type.${km.typeKey}`)}
          </Pill>
          <Box shrink={1} minW={0}>
            <Text variant="meta" color={line.color} lines={1}>
              {line.text}
            </Text>
          </Box>
        </Row>
      </Box>
    </Table.Cell>
  );
}

function FlowDot({ treatment }: Readonly<{ treatment: Treatment }>) {
  const t = useT();
  const m = statusMeta(treatment.status);
  const name = t(`pipeline.t.${treatment.key}`);
  const state = t(`pipeline.st.${treatment.status}`);
  const said = `${name} - ${state}`;
  return (
    <Tooltip label={said}>
      <Row
        center
        w={19}
        h={19}
        shrink={0}
        radius="circle"
        bg={m.bg}
        border={m.ring}
        accessibilityLabel={said}
      >
        <DotMark status={treatment.status} color={m.color} />
      </Row>
    </Tooltip>
  );
}

function DotMark({ status, color }: Readonly<{ status: string; color: ColorValue }>) {
  if (status === 'done') {
    return <Icon name="check" size={11} thickness={3.2} color={color} />;
  }
  if (status === 'failed') {
    return <Icon name="x" size={10} thickness={3.4} color={color} />;
  }
  if (status === 'running') {
    return <Spinner size={11} thickness={2} color={color} />;
  }
  return <PillDot tone={color} />;
}

function FlowDots({ treatments }: Readonly<{ treatments: readonly Treatment[] }>) {
  return (
    <Table.Cell row>
      {treatments.map((tr, i) => (
        <Row key={tr.key}>
          {i > 0 ? (
            <Box
              w={12}
              h={2}
              shrink={0}
              radius="pill"
              bg={treatments[i - 1]?.status === 'done' ? 'success' : 'tint/12'}
            />
          ) : null}
          <FlowDot treatment={tr} />
        </Row>
      ))}
    </Table.Cell>
  );
}
