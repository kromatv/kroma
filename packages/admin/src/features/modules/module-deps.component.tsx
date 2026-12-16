import { type Dependencies, depEntries } from '@kromatv/module-sdk';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Badge, type BadgeTone, Box, Row } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { pointLabel, type PointRef } from '#admin/features/modules/module-points';
import { SectionLabel } from '#admin/shared/page/section-label.component';

export type DepState = 'ok' | 'missing' | 'disabled' | 'optional';

export function depState(target: AdminModule | undefined, optional: boolean): DepState {
  if (!target) {
    return optional ? 'optional' : 'missing';
  }
  return target.enabled ? 'ok' : 'disabled';
}

const DEP_TONE: Record<DepState, BadgeTone> = {
  ok: 'success',
  missing: 'danger',
  disabled: 'neutral',
  optional: 'neutral',
};

const SUFFIX: Record<DepState, MessageKey | null> = {
  ok: null,
  missing: 'admin.modulesMissingSuffix',
  disabled: 'admin.modulesDisabledSuffix',
  optional: 'admin.modulesOptionalSuffix',
};

export function DepChip({ label, state }: Readonly<{ label: string; state: DepState }>) {
  const t = useT();
  const suffix = SUFFIX[state];
  return (
    <Badge tone={DEP_TONE[state]}>
      {label}
      {suffix ? ` (${t(suffix)})` : ''}
    </Badge>
  );
}

interface Declares {
  dependencies?: Dependencies | null;
  optionalDependencies?: Dependencies | null;
}

function declaredDeps({ dependencies, optionalDependencies }: Declares) {
  const required = depEntries(dependencies).map(({ id, version }) => ({
    id,
    version,
    optional: false,
  }));
  const optional = depEntries(optionalDependencies).map(({ id, version }) => ({
    id,
    version,
    optional: true,
  }));
  return [...required, ...optional];
}

/** Chips under a small heading. */
export function ChipGroup({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Box>
      <SectionLabel>{title}</SectionLabel>
      <Row wrap gap={6}>
        {children}
      </Row>
    </Box>
  );
}

/** What a module depends on, each chip saying whether this server holds it and
 *  has it on. Nothing when it depends on nothing. */
export function DependsOn({
  module,
  all,
}: Readonly<{ module: Declares; all: readonly AdminModule[] }>) {
  const t = useT();
  const deps = declaredDeps(module);
  if (deps.length === 0) {
    return null;
  }
  const byId = new Map(all.map((m) => [m.id, m]));
  return (
    <ChipGroup title={t('admin.modulesDependsOn')}>
      {deps.map((d) => (
        <DepChip
          key={d.id}
          label={d.version ? `${d.id}@${d.version}` : d.id}
          state={depState(byId.get(d.id), d.optional)}
        />
      ))}
    </ChipGroup>
  );
}

function answers(module: AdminModule, need: PointRef): boolean {
  return (module.contributes ?? []).some(
    (c) => c.point === need.point && (!need.id || c.id === need.id),
  );
}

function dependsOn(other: AdminModule, module: AdminModule): boolean {
  return declaredDeps(other).some((d) => d.id === module.id);
}

function dependents(module: AdminModule, all: readonly AdminModule[]): AdminModule[] {
  return all.filter(
    (other) =>
      other.id !== module.id &&
      (dependsOn(other, module) || (other.consumes ?? []).some((need) => answers(module, need))),
  );
}

function Needs({ module, all }: Readonly<{ module: AdminModule; all: readonly AdminModule[] }>) {
  const t = useT();
  const needs = module.consumes ?? [];
  if (needs.length === 0) {
    return null;
  }
  return (
    <ChipGroup title={t('admin.modulesNeeds')}>
      {needs.map((need) => {
        const by = all.find((m) => m.enabled && answers(m, need));
        const label = pointLabel(need);
        return (
          <DepChip
            key={`need:${need.point}:${need.id ?? ''}`}
            label={by ? `${label} · ${by.name}` : label}
            state={by ? 'ok' : 'missing'}
          />
        );
      })}
    </ChipGroup>
  );
}

function NeededBy({ module, all }: Readonly<{ module: AdminModule; all: readonly AdminModule[] }>) {
  const t = useT();
  const requiredBy = dependents(module, all);
  if (requiredBy.length === 0) {
    return null;
  }
  return (
    <ChipGroup title={t('admin.modulesNeededBy')}>
      {requiredBy.map((d) => (
        <DepChip key={d.id} label={d.name} state={d.enabled ? 'ok' : 'disabled'} />
      ))}
    </ChipGroup>
  );
}

function hasDeps(module: AdminModule, all: readonly AdminModule[]): boolean {
  const needs = module.consumes ?? [];
  return declaredDeps(module).length > 0 || needs.length > 0 || dependents(module, all).length > 0;
}

/** A module's dependency status in both directions: what it depends on and the
 *  points it calls, each colored by whether it is satisfied, and what depends
 *  on it. */
export function ModuleDeps({
  module,
  all,
}: Readonly<{ module: AdminModule; all: readonly AdminModule[] }>) {
  if (!hasDeps(module, all)) {
    return null;
  }
  return (
    <Box mt={8} gap={6}>
      <DependsOn module={module} all={all} />
      <Needs module={module} all={all} />
      <NeededBy module={module} all={all} />
    </Box>
  );
}
