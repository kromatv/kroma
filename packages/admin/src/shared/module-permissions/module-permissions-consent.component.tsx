import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Icon, type IconName, Row, Text } from '@kromatv/ui/kit';
import type { ModuleAccess } from '#admin/shared/module-permissions/module-permissions';
import {
  consentOverview,
  extendedSentence,
  type SharedAccess,
} from '#admin/shared/module-permissions/module-permissions-overview';
import { PermissionsSheet } from '#admin/shared/module-permissions/module-permissions-sheet.component';
import {
  changeText,
  type UpdateChange,
} from '#admin/shared/module-permissions/module-update-changes';
import {
  ModuleVerdict,
  Verdict,
} from '#admin/shared/module-permissions/module-permissions-verdict.component';
import {
  CATEGORY_VIEW,
  GLYPH_SIZE,
  lineKey,
} from '#admin/shared/module-permissions/module-permissions-view';
import { listOf } from '#admin/shared/module-permissions/module-permissions-words';

function whoSays(line: SharedAccess, declared: number, t: Translate): string | null {
  if (declared < 2) {
    return null;
  }
  if (line.modules.length === declared) {
    return t('modulePermissions.allModules', { count: declared });
  }
  return listOf(line.modules, t);
}

function SharedLine({ line, declared }: Readonly<{ line: SharedAccess; declared: number }>) {
  const t = useT();
  const who = whoSays(line, declared, t);
  return (
    <Row gap={14} align="flex-start" py={7}>
      <Box pt={1}>
        <Icon name={CATEGORY_VIEW[line.category].icon} size={GLYPH_SIZE} color="glyph" />
      </Box>
      <Box flex minW={0} gap={2}>
        <Text variant="label">{t(lineKey(line.category, line.access))}</Text>
        <Text variant="meta" color="textMuted">
          {who
            ? t('modulePermissions.lineDetail', { detail: line.brief, modules: who })
            : line.brief}
        </Text>
      </Box>
    </Row>
  );
}

const CHANGE_ICON: Record<UpdateChange['kind'], IconName> = {
  answers: 'puzzle',
  adopts: 'database',
  elsewhere: 'arrows-exchange',
};

function ChangeLines({ changes }: Readonly<{ changes: readonly UpdateChange[] }>) {
  const t = useT();
  if (changes.length === 0) {
    return null;
  }
  return (
    <Box>
      {changes.map((change) => (
        <Row key={`${change.kind}:${change.id}`} gap={14} align="flex-start" py={7}>
          <Box pt={1}>
            <Icon name={CHANGE_ICON[change.kind]} size={GLYPH_SIZE} color="glyph" />
          </Box>
          <Box flex minW={0}>
            <Text variant="meta">{changeText(change, t)}</Text>
          </Box>
        </Row>
      ))}
    </Box>
  );
}

function Reach({
  entries,
  extended,
  updating,
}: Readonly<{
  entries: readonly ModuleAccess[];
  extended: readonly { id: string; line: string }[];
  updating: boolean;
}>) {
  const t = useT();
  const [only] = entries;
  if (entries.length === 1 && only) {
    if (!updating) {
      return <ModuleVerdict source={only.source} />;
    }
    const sentence = only.source ? extendedSentence(only.source, t) : null;
    if (!sentence) {
      return null;
    }
    return (
      <Verdict extended title={t('modulePermissions.extended')}>
        <Callout.Detail>{sentence}</Callout.Detail>
      </Verdict>
    );
  }
  if (extended.length > 0) {
    return (
      <Verdict extended title={t('modulePermissions.extendedCount', { count: extended.length })}>
        {extended.map((one) => (
          <Callout.Detail key={one.id}>{one.line}</Callout.Detail>
        ))}
      </Verdict>
    );
  }
  if (updating) {
    return null;
  }
  return (
    <Verdict extended={false} title={t('modulePermissions.noneExtended')}>
      <Callout.Detail>{t('modulePermissions.noneExtendedHint')}</Callout.Detail>
    </Verdict>
  );
}

/** What an install lets its modules do, said once for all of them, with the
 *  sheet one press away. An update says only what it adds: `entries` then
 *  carries what is new, `changes` what else it changes, and `sheet` everything
 *  each module declares. `unofficial` counts the modules the official registry
 *  does not ship. */
export function ConsentSummary({
  entries,
  sheet,
  changes,
  updating,
  unofficial,
}: Readonly<{
  entries: readonly ModuleAccess[];
  sheet: readonly ModuleAccess[];
  changes: readonly UpdateChange[];
  updating: boolean;
  unofficial: number;
}>) {
  const t = useT();
  const { extended, shared } = consentOverview(entries, t);
  const declared = entries.filter((entry) => entry.source).length;
  const heading = updating
    ? t('modulePermissions.canDoAdded')
    : t('modulePermissions.canDo', { count: entries.length });
  const nothingNew = updating && [extended, shared, changes].every((list) => list.length === 0);
  return (
    <Box gap={12}>
      <Text variant="label" accessibilityRole="header">
        {heading}
      </Text>
      <Reach entries={entries} extended={extended} updating={updating} />
      {unofficial > 0 ? (
        <Callout.Root icon="info-circle">
          <Callout.Title>{t('modulePermissions.thirdParty', { count: unofficial })}</Callout.Title>
        </Callout.Root>
      ) : null}
      {nothingNew ? (
        <Text variant="meta" color="textMuted">
          {t('modulePermissions.nothingAdded')}
        </Text>
      ) : null}
      {shared.length > 0 ? (
        <Box>
          {shared.map((line) => (
            <SharedLine key={line.category} line={line} declared={declared} />
          ))}
        </Box>
      ) : null}
      <ChangeLines changes={changes} />
      <Row ms={-14}>
        <Button
          variant="ghost"
          size="sm"
          iconRight="chevron-right"
          label={t(
            sheet.length > 1 ? 'modulePermissions.detailsPerModule' : 'modulePermissions.details',
          )}
          onPress={() => void PermissionsSheet.call({ modules: sheet })}
        />
      </Row>
    </Box>
  );
}
