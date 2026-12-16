import { ModuleId, type StoreCatalog, type StoreModule } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Badge, Box, DataField, Grid, Progress, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { ModuleConfigForm } from '#admin/features/modules/module-config-form.component';
import { ChipGroup, DependsOn, ModuleDeps } from '#admin/features/modules/module-deps.component';
import { type OpModule, opPct, PHASE_KEY, runningPct } from '#admin/features/modules/module-ops';
import { pointLabel, type PointRef } from '#admin/features/modules/module-points';
import { SectionLabel } from '#admin/shared/page/section-label.component';

export function Meta({ rows }: Readonly<{ rows: [string, ReactNode][] }>) {
  return (
    <Grid columns={2} gap={16} rowGap={12}>
      {rows.map(([k, v]) => (
        <DataField.Root key={k} size="sm">
          <DataField.Label>{k}</DataField.Label>
          <DataField.Value>{v}</DataField.Value>
        </DataField.Root>
      ))}
    </Grid>
  );
}

function PointBadges({ title, refs }: Readonly<{ title: string; refs: readonly PointRef[] }>) {
  if (refs.length === 0) {
    return null;
  }
  return (
    <ChipGroup title={title}>
      {refs.map((ref) => (
        <Badge key={`${ref.point}:${ref.id ?? ''}`} tone="neutral">
          {pointLabel(ref)}
        </Badge>
      ))}
    </ChipGroup>
  );
}

function PointChips({ entry }: Readonly<{ entry: StoreModule }>) {
  const t = useT();
  return (
    <>
      <PointBadges title={t('admin.modulesAnswers')} refs={entry.contributes} />
      <PointBadges title={t('admin.modulesNeeds')} refs={entry.consumes} />
    </>
  );
}

/** What a module depends on and what depends on it: from the server's own view
 *  once it holds the module, else from the catalog's row. */
export function DepsSection({
  installed,
  entry,
  all,
}: Readonly<{
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  all: AdminModule[];
}>) {
  if (installed) {
    return <ModuleDeps module={installed} all={all} />;
  }
  if (!entry) {
    return null;
  }
  return (
    <>
      <DependsOn module={entry} all={all} />
      <PointChips entry={entry} />
    </>
  );
}

function AddonBadge({ addon }: Readonly<{ addon: StoreModule }>) {
  const t = useT();
  const held = Boolean(addon.installedVersion);
  return (
    <Badge tone={held ? 'success' : 'neutral'}>
      {addon.name}
      {held ? ` (${t('admin.modulesInstalled').toLowerCase()})` : ` · v${addon.version}`}
    </Badge>
  );
}

/** The catalog's modules built to plug into module `id`. */
export function Addons({
  id,
  catalog,
}: Readonly<{ id: string; catalog: StoreCatalog | null | undefined }>) {
  const t = useT();
  const addons = (catalog?.modules ?? []).filter(
    (m) => m.id !== id && Object.hasOwn(m.dependencies, id),
  );
  if (addons.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionLabel>{t('admin.modulesAddons')}</SectionLabel>
      <Row wrap gap={6}>
        {addons.map((m) => (
          <AddonBadge key={m.id} addon={m} />
        ))}
      </Row>
    </Box>
  );
}

/** The settings of a module the server holds: the panels its frontend brings,
 *  where the shell draws them, and the form for those its manifest declares. */
export function ModuleSettings({ module }: Readonly<{ module: AdminModule }>) {
  const t = useT();
  const { ModulePanels } = useAdminPlatform();
  const heading = <SectionLabel>{t('admin.modulesSettings')}</SectionLabel>;
  if ((module.config ?? []).length === 0) {
    return <ModulePanels moduleId={module.id} heading={heading} />;
  }
  return (
    <Box>
      {heading}
      <ModulePanels moduleId={module.id} heading={null} />
      <ModuleConfigForm moduleId={ModuleId.parse(module.id)} />
    </Box>
  );
}

export function OpProgress({ op }: Readonly<{ op: OpModule }>) {
  const t = useT();
  const pct = opPct(op);
  return (
    <Box>
      <Row between mb={6}>
        <Text variant="meta" color="textDim">
          {t(PHASE_KEY[op.phase])}
        </Text>
        {pct === null ? null : (
          <Text variant="meta" color="textDim">
            {pct}%
          </Text>
        )}
      </Row>
      <Progress
        value={runningPct(op.phase, pct) / 100}
        thickness={5}
        color={op.phase === 'done' ? 'success' : 'accent'}
        rounded
      />
    </Box>
  );
}
