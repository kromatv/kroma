import type { KindCount, PackageKind } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Chip, type IconName } from '@kromatv/ui/kit';

const KIND: Record<PackageKind, { label: MessageKey; icon: IconName }> = {
  crate: { label: 'licenses.crate', icon: 'brand-rust' },
  npm: { label: 'licenses.npm', icon: 'brand-npm' },
  asset: { label: 'licenses.asset', icon: 'typography' },
};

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
  const choices = [
    { kind: null, label: t('licenses.all'), icon: undefined, count: total },
    ...kinds.map((one) => ({ ...one, label: t(KIND[one.kind].label), icon: KIND[one.kind].icon })),
  ];
  return (
    <Box row wrap gap={8} role="group" aria-label={t('licenses.kinds')}>
      {choices.map((choice) => (
        <Chip
          key={choice.kind ?? 'all'}
          variant="subtle"
          active={choice.kind === kind}
          icon={choice.icon}
          label={choice.label}
          count={choice.count}
          onPress={() => onKindChange(choice.kind)}
        />
      ))}
    </Box>
  );
}
