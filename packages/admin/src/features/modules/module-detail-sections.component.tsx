import { ModuleId } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Box, Progress, Row, Text } from '@kromatv/ui/kit';
import { ModuleConfigForm } from '#admin/features/modules/module-config-form.component';
import { type OpModule, opPct, PHASE_KEY, runningPct } from '#admin/features/modules/module-ops';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { SectionLabel } from '#admin/shared/page/section-label.component';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';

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

/** How far an operation is with the module, across the whole page. */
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
        label={t(PHASE_KEY[op.phase])}
        value={runningPct(op.phase, pct) / 100}
        thickness={5}
        color={op.phase === 'done' ? 'success' : 'accent'}
        rounded
      />
    </Box>
  );
}
