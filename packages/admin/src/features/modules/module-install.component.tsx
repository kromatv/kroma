import type { StorePlan } from '@kromatv/client/modules';
import type { Translate } from '@kromatv/i18n';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Box, Dialog, Divider, Icon, Progress, Row, Text } from '@kromatv/ui/kit';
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
import { planWords } from '#admin/features/modules/module-plan-words';
import {
  type InstallStage,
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
      <Progress value={value / 100} color={done ? 'success' : 'accent'} thickness={5} rounded />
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

function dialogTitle(stage: InstallStage, name: string, updating: boolean, t: Translate): string {
  if (stage === 'done') {
    return t('admin.modulesPhaseDone');
  }
  if (stage === 'error') {
    return t('admin.modulesInstallFailed');
  }
  return t(updating ? 'admin.modulesUpdateTitle' : 'admin.modulesInstallTitle', { name });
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
  updating: boolean;
  onClose: () => void;
  onRun: () => void;
}

function StageActions({
  stage,
  failed,
  busy,
  updating,
  onClose,
  onRun,
}: Readonly<StageActionsProps>) {
  const t = useT();
  if (stage !== 'plan' || failed) {
    return <Dialog.Actions onCancel={onClose} cancelLabel={t('common.close')} />;
  }
  return (
    <Dialog.Actions
      onCancel={onClose}
      cancelLabel={t('common.cancel')}
      onConfirm={onRun}
      confirmLabel={t(updating ? 'admin.modulesUpdate' : 'admin.modulesInstall')}
      disabled={busy}
    />
  );
}

function useKnown() {
  const locale = useLocale();
  const { modules, catalog } = useModuleData();
  const offered = catalog?.modules ?? [];
  const icons = Object.fromEntries(offered.map((m) => [m.id, m.icon]));
  return { installed: modules ?? [], icons, words: planWords(offered, locale) };
}

function requestOf(plan: StorePlan | null, id: string) {
  const requested = plan?.modules.find((m) => m.id === plan.requested);
  return { name: requested?.name ?? id, updating: Boolean(requested?.installedVersion) };
}

function showsRows(stage: InstallStage, rows: readonly ProgressRow[]): boolean {
  return stage === 'running' || (stage === 'error' && rows.length > 0);
}

/** The install of module `id`: the plan to accept before anything is fetched,
 *  then each module's progress while it installs. Resolves true when an
 *  install was attempted, so the caller refreshes, and false on a cancel. A
 *  running install cannot be cancelled, so neither can the dialog. */
export const InstallModal = createCallable<{ id: string }, boolean>(({ call, id }) => {
  const t = useT();
  const fmt = useFormat();
  const { words, ...shown } = useKnown();
  const install = useInstallRun(id, words.nameOf);
  const { stage } = install;
  const asked = useInstallPlan(id, stage);
  const plan = asked.plan && words.plan(asked.plan);
  const { name, updating } = requestOf(plan, id);
  const rows = runningRows(plan, install.op);
  const subtitle =
    stage === 'plan' && plan ? planSubtitle(plan, asked.optional, fmt.bytes, t) : undefined;
  const close = () => {
    if (stage !== 'running') {
      call.end(stage !== 'plan');
    }
  };
  return (
    <Dialog.Root
      open
      title={dialogTitle(stage, name, updating, t)}
      description={subtitle}
      onClose={close}
      width="md"
    >
      <Dialog.Panel>
        {stage === 'plan' ? (
          <PlanBody
            plan={plan}
            error={asked.error}
            optional={words.optional(asked.optional)}
            include={asked.include}
            onIncludeChange={asked.setInclude}
            icons={shown.icons}
            installed={shown.installed}
          />
        ) : null}
        {showsRows(stage, rows) ? <RunningRows rows={rows} op={install.op} /> : null}
        <Outcome stage={stage} result={install.result} />
      </Dialog.Panel>
      {stage === 'running' ? null : (
        <Dialog.Footer>
          <StageActions
            stage={stage}
            failed={asked.error !== null}
            busy={asked.busy || !plan}
            updating={updating}
            onClose={close}
            onRun={() => install.run(asked.include)}
          />
        </Dialog.Footer>
      )}
    </Dialog.Root>
  );
});
