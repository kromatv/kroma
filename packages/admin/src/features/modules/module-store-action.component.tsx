import type { StoreModule } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Badge, Box, Button, Icon, Progress, Row, Text } from '@kromatv/ui/kit';
import { type OpModule, opPct, PHASE_KEY, runningPct } from '#admin/features/modules/module-ops';
import { refusedAsInstalled } from '#admin/features/modules/module-refusal';
import { canUpdate } from '#admin/shared/module-api/module-api';

/** A module's live progress in a small space: the phase above a thin bar. */
export function OpProgress({ op }: Readonly<{ op: OpModule }>) {
  const t = useT();
  const pct = opPct(op);
  return (
    <Box w={112} shrink={0}>
      <Row between mb={4}>
        <Text variant="overline" color="textDim">
          {t(PHASE_KEY[op.phase])}
        </Text>
        {pct !== null && op.phase === 'download' ? (
          <Text variant="overline" color="textDim">
            {pct}%
          </Text>
        ) : null}
      </Row>
      <Progress
        label={t(PHASE_KEY[op.phase])}
        value={runningPct(op.phase, pct) / 100}
        thickness={4}
        rounded
      />
    </Box>
  );
}

function Installed() {
  const t = useT();
  return (
    <Row shrink={0} gap={4}>
      <Icon name="circle-check-filled" size={15} color="success" />
      <Text variant="meta" color="success">
        {t('admin.modulesInstalled')}
      </Text>
    </Row>
  );
}

/** What a press on a module of the catalog can ask for. */
export interface StoreHandlers {
  onOpen: () => void;
  onInstall: () => void;
  onUpdate: () => void;
}

/** One module of the catalog, and the work running on it. */
export interface StoreItemProps extends StoreHandlers {
  m: StoreModule;
  op: OpModule | undefined;
}

/** What this server can do with a module of the catalog, or how far it is
 *  with it. */
export function StoreAction({ m, op, onInstall, onUpdate }: Readonly<StoreItemProps>) {
  const t = useT();
  if (op) {
    return <OpProgress op={op} />;
  }
  if (canUpdate(m)) {
    return <Button variant="glass" size="sm" label={t('admin.modulesUpdate')} onPress={onUpdate} />;
  }
  if (m.installedVersion && !refusedAsInstalled(m)) {
    return <Installed />;
  }
  if (!m.compatible) {
    return <Badge tone="neutral">{t('admin.modulesIncompatible')}</Badge>;
  }
  return <Button variant="glass" size="sm" label={t('admin.modulesInstall')} onPress={onInstall} />;
}
