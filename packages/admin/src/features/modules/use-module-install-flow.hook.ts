import type { StoreInstallReport, StoreOptionalModule, StorePlan } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { type ChosenVersion, DataTooNewError, message } from '#admin/shared/module-api/module-api';
import type { StoreOp } from '#admin/features/modules/module-ops';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

/** Where an install dialog is: showing the plan, installing, asking whether the
 *  module's data may go back too, or ended. */
export type InstallStage = 'plan' | 'running' | 'data' | 'done' | 'error';

/** The module to install, at the newest version this server runs unless
 *  `version` names another. */
export interface InstallTarget {
  id: string;
  version?: string;
}

interface Offered {
  plan: StorePlan | undefined;
  optional: StoreOptionalModule[];
}

function grown(optional: readonly StoreOptionalModule[], plan: StorePlan) {
  const known = new Set(optional.map((m) => m.id));
  return [...optional, ...plan.optional.filter((m) => !known.has(m.id))];
}

function withSuggested(include: readonly string[], plan: StorePlan): string[] {
  const picks = plan.optional.filter((m) => m.suggested).map((m) => m.id);
  return [...new Set([...include, ...picks])];
}

function useOffered(
  plan: StorePlan | undefined,
  pick: (next: (was: string[]) => string[]) => void,
) {
  const [offered, setOffered] = useState<Offered>({ plan: undefined, optional: [] });
  if (plan && plan !== offered.plan) {
    setOffered({ plan, optional: grown(offered.optional, plan) });
    if (!offered.plan) {
      pick((was) => withSuggested(was, plan));
    }
  }
  return offered.optional;
}

/** The plan of installing `target` with the add-ons in `include`, asked again
 *  whenever they change while the dialog shows it. An add-on once offered
 *  stays in `optional`, and the first plan's suggestions start checked. */
export function useInstallPlan({ id, version }: InstallTarget, stage: InstallStage) {
  const moduleApi = useModuleApi();
  const [include, setInclude] = useState<string[]>([]);
  const asked = useQuery({
    queryKey: ['admin', 'store', 'plan', id, version, include],
    queryFn: () => moduleApi.fetchInstallPlan(id, [...include], { version }),
    placeholderData: keepPreviousData,
    enabled: stage === 'plan',
    retry: false,
  });
  const optional = useOffered(asked.data, setInclude);
  return {
    plan: asked.data ?? null,
    busy: asked.isFetching,
    error: asked.error ? message(asked.error) : null,
    optional,
    include,
    setInclude,
  };
}

function installOf(ops: Record<string, StoreOp>, id: string): StoreOp | undefined {
  return Object.values(ops).find((op) => op.kind === 'install' && op.requested === id);
}

interface InstallState {
  stage: InstallStage;
  result: string | null;
  copiedAt: number | null;
}

const PLANNED: InstallState = { stage: 'plan', result: null, copiedAt: null };

function refusedAs(e: unknown): InstallState {
  return e instanceof DataTooNewError
    ? { stage: 'data', result: null, copiedAt: e.copiedAt }
    : { stage: 'error', result: message(e), copiedAt: null };
}

/** Installs `target`, called what `nameOf` says: the stage it is at, the
 *  operation the server streams for it once started, and the words it ended
 *  with. A version that cannot read the module's data stops at the `data`
 *  stage, where `copiedAt` dates the data it would go back to, and `agree`
 *  installs it all the same. */
export function useInstallRun(
  { id, version }: InstallTarget,
  nameOf: (id: string, name: string) => string,
) {
  const t = useT();
  const moduleApi = useModuleApi();
  const { ops } = useModuleOps();
  const [state, setState] = useState(PLANNED);
  const [sent, setSent] = useState<readonly string[]>([]);
  const installed = ({ requested, installed: all }: StoreInstallReport) => {
    const name = nameOf(requested, all.find((m) => m.id === requested)?.name ?? requested);
    setState({ ...PLANNED, stage: 'done', result: t('admin.modulesInstallSuccess', { name }) });
  };
  const send = (include: readonly string[], chosen: ChosenVersion) => {
    setSent(include);
    setState({ ...PLANNED, stage: 'running' });
    void moduleApi
      .installById(id, [...include], chosen)
      .then(installed, (e: unknown) => setState(refusedAs(e)));
  };
  return {
    ...state,
    op: state.stage === 'plan' ? undefined : installOf(ops, id),
    run: (include: readonly string[]) => send(include, { version }),
    agree: () => send(sent, { version, rewindsData: true }),
  };
}
