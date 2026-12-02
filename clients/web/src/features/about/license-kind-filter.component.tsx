import type { KindCount, PackageKind } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Chip, type IconName } from '@kromatv/ui/kit';
import { PACKAGE_KIND } from '#web/features/about/package-kind';

const faceOf = (kind: PackageKind | null): { label: MessageKey; icon?: IconName } =>
  kind === null ? { label: 'licenses.all' } : PACKAGE_KIND[kind];

interface LicenseKindFilterProps {
  kinds: readonly KindCount[];
  total: number;
  kind: PackageKind | null;
  onKindChange: (next: PackageKind | null) => void;
}

/** Narrows the licenses list to one kind of package, each choice counting what
 * it would show. A list of a single kind draws nothing. */
export function LicenseKindFilter({
  kinds,
  total,
  kind,
  onKindChange,
}: Readonly<LicenseKindFilterProps>) {
  const t = useT();
  if (kinds.length < 2) {
    return null;
  }
  const choices: { kind: PackageKind | null; count: number }[] = [
    { kind: null, count: total },
    ...kinds,
  ];
  return (
    <Box row wrap gap={8} role="group" aria-label={t('licenses.kinds')}>
      {choices.map((choice) => (
        <Chip
          key={choice.kind ?? 'all'}
          variant="subtle"
          active={choice.kind === kind}
          icon={faceOf(choice.kind).icon}
          label={t(faceOf(choice.kind).label)}
          count={choice.count}
          onPress={() => onKindChange(choice.kind)}
        />
      ))}
    </Box>
  );
}
