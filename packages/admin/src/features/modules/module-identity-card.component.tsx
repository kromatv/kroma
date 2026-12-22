import type { StoreModule } from '@kromatv/client/modules';
import { useT } from '@kromatv/ui';
import { Row, Surface, Text } from '@kromatv/ui/kit';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import { ModuleIcon, useInstalledIcon } from '#admin/features/modules/module-icon.component';
import { useNewestText, useRefusalText } from '#admin/features/modules/module-refusal';
import { Pill } from '#admin/shared/pills/pill.component';

interface IdentityCardProps {
  id: string;
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
  update: boolean;
  description: string;
}

function StatePill({ installed }: Readonly<{ installed: AdminModule | undefined }>) {
  const t = useT();
  if (!installed) {
    return null;
  }
  return installed.enabled ? (
    <Pill ink="success" bg="success/14" variant="overline">
      {t('admin.modulesEnabled')}
    </Pill>
  ) : (
    <Pill ink="textDim" bg="tint/6" variant="overline">
      {t('admin.modulesDisabled')}
    </Pill>
  );
}

function LibraryPill({ entry }: Readonly<{ entry: StoreModule | undefined }>) {
  const t = useT();
  return entry?.library ? (
    <Pill ink="textMuted" bg="tint/6" variant="overline">
      {t('admin.modulesLibraryChip')}
    </Pill>
  ) : null;
}

function UpdatePill({
  entry,
  update,
}: Readonly<{ entry: StoreModule | undefined; update: boolean }>) {
  const t = useT();
  return update && entry ? (
    <Pill ink="accentText" bg="accentSoft" variant="overline">
      {t('admin.modulesUpdateChip', { version: entry.version })}
    </Pill>
  ) : null;
}

/** A module's picture, its state and what it says it is. */
export function IdentityCard({
  id,
  installed,
  entry,
  update,
  description,
}: Readonly<IdentityCardProps>) {
  const served = useInstalledIcon(id);
  return (
    <Surface elevated radius="xl" pad="lg" gap={16}>
      <Row gap={16} align="center">
        <ModuleIcon src={installed ? served : entry?.icon} size={56} radius="xl" />
        <Row wrap gap={6} shrink={1} minW={0}>
          <LibraryPill entry={entry} />
          <StatePill installed={installed} />
          <UpdatePill entry={entry} update={update} />
        </Row>
      </Row>
      {description ? (
        <Text variant="meta" color="textMuted">
          {description}
        </Text>
      ) : null}
    </Surface>
  );
}

function Problem({
  text,
  color,
}: Readonly<{ text: string | null | undefined; color: 'danger' | 'textDim' }>) {
  return text ? (
    <Text variant="meta" color={color}>
      {text}
    </Text>
  ) : null;
}

interface ProblemsProps {
  failure: string | null | undefined;
  entry: StoreModule | undefined;
  withdrawn: boolean;
}

/** What went wrong with the last change, what keeps this server from the
 *  catalog's version, and that no registry lists the module any more. */
export function Problems({ failure, entry, withdrawn }: Readonly<ProblemsProps>) {
  const t = useT();
  const incompatible = useRefusalText(entry);
  const newest = useNewestText(entry);
  return (
    <>
      <Problem text={failure} color="danger" />
      <Problem text={incompatible} color={entry?.updateBlocked ? 'textDim' : 'danger'} />
      <Problem text={newest} color="textDim" />
      <Problem text={withdrawn ? t('admin.modulesWithdrawnHint') : null} color="danger" />
    </>
  );
}
