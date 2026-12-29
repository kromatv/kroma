import type { StorePlan } from '@kromatv/client/modules';
import type { Translate } from '@kromatv/i18n';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Box, Callout, Dialog, Divider, Icon, Progress, Row, Text } from '@kromatv/ui/kit';
import { Fragment } from 'react';
import { createCallable } from 'react-call';
import { useModuleData } from '#admin/features/modules/module-data.hook';
import {
  ErrorBox,
  PlanBody,
  planSubtitle,
} from '#admin/shared/module-permissions/module-install-plan';
import {
  type OpModule,
  opPct,
  PHASE_KEY,
  runningPct,
  runningRows,
  type StoreOp,
} from '#admin/features/modules/module-ops';
import {
  dataText,
  dialogTitle,
  type Requested,
  requestOf,
  runLabel,
} from '#admin/features/modules/module-install-words';
import { planWords } from '#admin/features/modules/module-plan-words';
import {
  type InstallStage,
  type InstallTarget,
  useInstallPlan,
  useInstallRun,
} from '#admin/features/modules/use-module-install-flow.hook';

function phaseWords(op: OpModule | undefined, t: Translate): string {
  const phase = op?.phase ?? 'wait';
  const pct = op ? opPct(op) : null;
  const words = t(PHASE_KEY[phase]);
  return phase === 'download' && pct !== null ? `${words} · ${pct}%` : words;
}

function RunningRow({ name, op }: Readonly<{ name: string; op: OpModule | undefined }>) {
  const t = useT();
  const done = op?.phase === 'done';
  const value = op ? runningPct(op.phase, opPct(op)) : 0;
  return (
    <Box py={8}>
      <Row between gap={12} mb={6}>
        <Text variant="meta" lines={1}>
          {name}
        </Text>
        <Text variant="meta" color={done ? 'success' : 'textDim'} shrink={0}>
          {phaseWords(op, t)}
        </Text>
      </Row>
      <Progress
        label={name}
        value={value / 100}
        color={done ? 'success' : 'accent'}
        thickness={5}
        rounded
      />
    </Box>
  );
}

interface ProgressRow {
  id: string;
  name: string;
}

function RunningRows({
  rows,
  op,
}: Readonly<{ rows: readonly ProgressRow[]; op: StoreOp | undefined }>) {
  return (
    <Box>
      {rows.map((row, at) => (
        <Fragment key={row.id}>
          {at > 0 ? <Divider color="tint/5" /> : null}
          <RunningRow name={row.name} op={op?.modules[row.id]} />
        </Fragment>
      ))}
    </Box>
  );
}

function Outcome({ stage, result }: Readonly<{ stage: InstallStage; result: string | null }>) {
  if (stage === 'error') {
    return <ErrorBox text={result ?? ''} />;
  }
  if (stage !== 'done') {
    return null;
  }
  return (
    <Box row align="flex-start" gap={10}>
      <Box mt={2} shrink={0}>
        <Icon name="circle-check-filled" size={18} color="success" />
      </Box>
      <Text variant="meta" color="success">
        {result}
      </Text>
    </Box>
  );
}

interface StageActionsProps {
  stage: InstallStage;
  failed: boolean;
  busy: boolean;
  requested: Requested;
  copied: boolean;
  onClose: () => void;
  onRun: () => void;
  onAgree: () => void;
}

function DataActions({ copied, onClose, onAgree }: Readonly<StageActionsProps>) {
  const t = useT();
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={onAgree}
      confirmLabel={t(copied ? 'admin.moduleStore.dataRestore' : 'admin.moduleStore.dataEmpty')}
      destructive
    />
  );
}

function PlanActions({ busy, requested, onClose, onRun }: Readonly<StageActionsProps>) {
  const t = useT();
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={onRun}
      confirmLabel={runLabel(requested, t)}
      disabled={busy}
    />
  );
}

function StageActions(props: Readonly<StageActionsProps>) {
  const t = useT();
  const { stage, failed, onClose } = props;
  if (stage === 'data') {
    return <DataActions {...props} />;
  }
  return stage === 'plan' && !failed ? (
    <PlanActions {...props} />
  ) : (
    <Dialog.Actions onCancel={onClose} cancelLabel={t('common.close')} />
  );
}

function KeptNote({ shown }: Readonly<{ shown: boolean }>) {
  const t = useT();
  return shown ? (
    <Callout.Root icon="pin" size="sm">
      <Callout.Title>{t('admin.moduleStore.versionKeptNote')}</Callout.Title>
    </Callout.Root>
  ) : null;
}

interface DataQuestionProps {
  shown: boolean;
  requested: Requested;
  copiedAt: number | null;
}

function DataQuestion({ shown, requested, copiedAt }: Readonly<DataQuestionProps>) {
  const t = useT();
  const locale = useLocale();
  return shown ? (
    <Text variant="body" color="textMuted">
      {dataText(requested, { copiedAt, locale }, t)}
    </Text>
  ) : null;
}

function useKnown() {
  const locale = useLocale();
  const { modules, catalog } = useModuleData();
  const offered = catalog?.modules ?? [];
  const icons = Object.fromEntries(offered.map((m) => [m.id, m.icon]));
  return { installed: modules ?? [], icons, words: planWords(offered, locale) };
}

interface PlanStageProps {
  plan: StorePlan | null;
  asked: ReturnType<typeof useInstallPlan>;
  known: ReturnType<typeof useKnown>;
}

function PlanStage({ plan, asked, known }: Readonly<PlanStageProps>) {
  return (
    <>
      <PlanBody
        plan={plan}
        error={asked.error}
        optional={known.words.optional(asked.optional)}
        include={asked.include}
        onIncludeChange={asked.setInclude}
        icons={known.icons}
        installed={known.installed}
      />
      <KeptNote shown={plan?.held === true && asked.error === null} />
    </>
  );
}

function showsRows(stage: InstallStage, rows: readonly ProgressRow[]): boolean {
  return stage === 'running' || (stage === 'error' && rows.length > 0);
}

function closeOf(stage: InstallStage, end: (attempted: boolean) => void) {
  return stage === 'running' ? undefined : () => end(stage !== 'plan');
}

/** The install of module `id`, at `version` when it names one: the plan to
 *  accept before anything is fetched, then each module's progress while it
 *  installs. An earlier version that cannot read the module's data asks once
 *  more, about that data. Resolves true when an install was attempted, so the
 *  caller refreshes, and false on a cancel. A running install cannot be
 *  cancelled, so neither can the dialog. */
export const InstallModal = createCallable<InstallTarget, boolean>(({ call, id, version }) => {
  const t = useT();
  const fmt = useFormat();
  const known = useKnown();
  const { words } = known;
  const install = useInstallRun({ id, version }, words.nameOf);
  const { stage, copiedAt } = install;
  const asked = useInstallPlan({ id, version }, stage);
  const plan = asked.plan && words.plan(asked.plan);
  const requested = requestOf(plan, { id, version });
  const rows = runningRows(plan, install.op);
  const subtitle =
    stage === 'plan' && plan ? planSubtitle(plan, asked.optional, fmt.bytes, t) : undefined;
  const close = closeOf(stage, call.end);
  return (
    <Dialog.Root
      open
      title={dialogTitle(stage, requested, t)}
      description={subtitle}
      onClose={close}
      width="md"
    >
      <Dialog.Panel>
        {stage === 'plan' ? <PlanStage plan={plan} asked={asked} known={known} /> : null}
        <DataQuestion shown={stage === 'data'} requested={requested} copiedAt={copiedAt} />
        {showsRows(stage, rows) ? <RunningRows rows={rows} op={install.op} /> : null}
        <Outcome stage={stage} result={install.result} />
      </Dialog.Panel>
      {close ? (
        <Dialog.Footer>
          <StageActions
            stage={stage}
            failed={asked.error !== null}
            busy={asked.busy || !plan}
            requested={requested}
            copied={copiedAt !== null}
            onClose={close}
            onRun={() => install.run(asked.include)}
            onAgree={install.agree}
          />
        </Dialog.Footer>
      ) : null}
    </Dialog.Root>
  );
});
