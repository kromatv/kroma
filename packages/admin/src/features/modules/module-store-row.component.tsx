import type { StoreModule } from '@kromatv/client/modules';
import { type ModuleWording, moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { ListRow, Text } from '@kromatv/ui/kit';
import { OFFICIAL_SOURCE } from '#admin/features/modules/module-identity';
import type { OpModule } from '#admin/features/modules/module-ops';
import { useNewestText, useRefusalText } from '#admin/features/modules/module-refusal';
import { ModuleRow } from '#admin/features/modules/module-row.component';
import {
  StoreAction,
  type StoreItemProps,
} from '#admin/features/modules/module-store-action.component';
import { canUpdate } from '#admin/shared/module-api/module-api';

const FIRST_SENTENCE = /^.*?(?:。|[.!?](?=\s|$))/s;

function summaryOf({ tagline, description }: ModuleWording): string {
  return tagline ?? FIRST_SENTENCE.exec(description)?.[0] ?? description;
}

function isOffered(m: StoreModule, op: OpModule | undefined): boolean {
  return op !== undefined || canUpdate(m) || (m.compatible && !m.installedVersion);
}

function useOrigin(m: StoreModule): string {
  const t = useT();
  const source = m.source === OFFICIAL_SOURCE ? null : m.source;
  const library = m.library ? t('admin.modulesLibraryChip') : null;
  return [source, library].filter(Boolean).join(' · ');
}

function Origin({ m }: Readonly<{ m: StoreModule }>) {
  const origin = useOrigin(m);
  return origin ? <ListRow.Hint>{origin}</ListRow.Hint> : null;
}

function Standing({ m }: Readonly<{ m: StoreModule }>) {
  const t = useT();
  if (canUpdate(m)) {
    return (
      <Text variant="meta" color="accentText">
        {t('admin.modulesUpdateChip', { version: m.version })}
      </Text>
    );
  }
  return m.installedVersion ? (
    <Text variant="meta" color="success">
      {t('admin.modulesInstalled')}
    </Text>
  ) : null;
}

function Verdict({ m }: Readonly<{ m: StoreModule }>) {
  const refusal = useRefusalText(m);
  const newest = useNewestText(m);
  return (
    <>
      {refusal ? (
        <Text variant="meta" color={m.updateBlocked ? 'textDim' : 'danger'}>
          {refusal}
        </Text>
      ) : null}
      {newest ? <ListRow.Hint>{newest}</ListRow.Hint> : null}
    </>
  );
}

/** A module of the catalog on a phone: its name, what it does in one sentence
 *  and, where it matters, its source and what stands in its way. */
export function StoreRow(props: Readonly<StoreItemProps>) {
  const { m, op, onOpen } = props;
  const words = moduleWords(m, useLocale());
  return (
    <ModuleRow
      icon={m.icon}
      name={words.name}
      onOpen={onOpen}
      action={isOffered(m, op) ? <StoreAction {...props} /> : undefined}
    >
      <ListRow.Hint>{summaryOf(words)}</ListRow.Hint>
      <Origin m={m} />
      <Standing m={m} />
      <Verdict m={m} />
    </ModuleRow>
  );
}
