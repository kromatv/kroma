import type { UpdateOperation } from '@kromatv/client/admin';
import { useT } from '@kromatv/ui';
import { Badge, Box, Icon, Progress, Row, Surface, Text } from '@kromatv/ui/kit';

type Phase = UpdateOperation['phase'];

const STEPS = ['backing_up', 'preparing', 'installing', 'restarting', 'complete'] as const;

const STAGE: Record<Phase, number> = {
  backing_up: 0,
  queued: 1,
  preparing: 1,
  waiting_idle: 1,
  deferred: 1,
  installing: 2,
  restarting: 3,
  complete: 4,
  failed: 0,
};

const PHASE_KEYS = {
  backing_up: 'admin.updatesBackingUp',
  queued: 'admin.updatesQueued',
  preparing: 'admin.updatesPreparing',
  waiting_idle: 'admin.updatesWaitingIdle',
  deferred: 'admin.updatesWaitingIdle',
  installing: 'admin.updatesInstalling',
  restarting: 'admin.updatesRestarting',
  complete: 'admin.updatesComplete',
  failed: 'admin.updateFailed',
} as const;

function StepMark({
  index,
  stage,
  complete,
}: Readonly<{ index: number; stage: number; complete: boolean }>) {
  return (
    <Row w={28} h={28} center radius="pill" bg={index <= stage ? 'accentSoft' : 'tint/5'}>
      {index < stage || complete ? (
        <Icon name="check" size={16} color="success" />
      ) : (
        <Text variant="meta" color={index === stage ? 'accentText' : 'textDim'}>
          {index + 1}
        </Text>
      )}
    </Row>
  );
}

function Steps({ stage, complete }: Readonly<{ stage: number; complete: boolean }>) {
  const t = useT();
  return (
    <Box gap={16}>
      {STEPS.map((step, index) => (
        <Row key={step} gap={12}>
          <StepMark index={index} stage={stage} complete={complete} />
          <Text variant="label" color={index > stage ? 'textDim' : 'text'}>
            {t(PHASE_KEYS[step])}
          </Text>
          {index === stage && !complete ? <Badge tone="4K">{t('admin.updatesNow')}</Badge> : null}
        </Row>
      ))}
    </Box>
  );
}

function Heading({ operation, stage }: Readonly<{ operation: UpdateOperation; stage: number }>) {
  const t = useT();
  const complete = operation.phase === 'complete';
  return (
    <>
      <Row wrap between gap={12}>
        <Text variant="overline" color={complete ? 'success' : 'accentText'}>
          {t(complete ? 'admin.updatesComplete' : 'admin.updatesInProgress')}
        </Text>
        <Text variant="meta" color="textDim" font="mono">
          v{operation.target.version} · {operation.target.channel}
        </Text>
      </Row>
      <Box gap={12}>
        <Text variant="heading">{t(PHASE_KEYS[operation.phase])}</Text>
        <Text variant="meta" color="textDim">
          {t('admin.updatesStep', { step: String(stage + 1), total: String(STEPS.length) })}
        </Text>
      </Box>
    </>
  );
}

/** An update on its way: the stage it reached out of the five, until the server
 *  answers on the new build. */
export function UpdateProgress({ operation }: Readonly<{ operation: UpdateOperation }>) {
  const t = useT();
  const complete = operation.phase === 'complete';
  const stage = STAGE[operation.phase];
  return (
    <Surface
      elevated
      border={complete ? 'success/35' : 'accent/35'}
      radius="xl"
      pad="lg"
      mt={24}
      gap={24}
      accessibilityLiveRegion="polite"
    >
      <Heading operation={operation} stage={stage} />
      <Progress
        value={complete ? 1 : stage / (STEPS.length - 1)}
        waiting={!complete}
        thickness={6}
        label={t('admin.updatesStages')}
        color={complete ? 'success' : 'accent'}
      />
      <Steps stage={stage} complete={complete} />
      <Text variant="meta" color="textDim">
        {t(complete ? 'admin.updatesCompleteHint' : 'admin.updatesProgressHint')}
      </Text>
    </Surface>
  );
}
