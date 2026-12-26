import type { StoreOptionalModule, StorePlan } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { message } from '#admin/shared/module-api/module-api';
import type { StoreOp } from '#admin/features/modules/module-ops';
import { useModuleOps } from '#admin/features/modules/module-ops-provider.component';
import { useModuleApi } from '#admin/shared/module-api/use-module-api.hook';

/** Where an install dialog is: showing the plan, installing, or ended. */
export type InstallStage = 'plan' | 'running' | 'done' | 'error';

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

/** The plan of installing module `id` with the add-ons in `include`, asked again
 *  whenever they change while the dialog shows it. An add-on once offered
 *  stays in `optional`, and the first plan's suggestions start checked. */
export function useInstallPlan(id: string, stage: InstallStage) {
  const moduleApi = useModuleApi();
  const [include, setInclude] = useState<string[]>([]);
  const asked = useQuery({
    queryKey: ['admin', 'store', 'plan', id, include],
    queryFn: () => moduleApi.fetchInstallPlan(id, [...include]),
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

/** Installs module `id`, called what `nameOf` says: the stage it is at, the
 *  operation the server streams for it once started, and the words it ended
 *  with. */
export function useInstallRun(id: string, nameOf: (id: string, name: string) => string) {
  const t = useT();
  const moduleApi = useModuleApi();
  const { ops } = useModuleOps();
  const [stage, setStage] = useState<InstallStage>('plan');
  const [result, setResult] = useState<string | null>(null);
  const end = (next: InstallStage, words: string) => {
    setResult(words);
    setStage(next);
  };
  const run = (include: readonly string[]) => {
    setStage('running');
    void moduleApi.installById(id, [...include]).then(
      (report) => {
        const requested = report.installed.find((m) => m.id === report.requested);
        const name = nameOf(report.requested, requested?.name ?? report.requested);
        end('done', t('admin.modulesInstallSuccess', { name }));
      },
      (e: unknown) => end('error', message(e)),
    );
  };
  const op = stage === 'plan' ? undefined : installOf(ops, id);
  return { stage, result, op, run };
}
