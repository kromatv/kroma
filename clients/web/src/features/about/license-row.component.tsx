import type { ShippedPackage } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ListRow, Text } from '@kromatv/ui/kit';
import { PACKAGE_KIND, SURFACE } from '#web/features/about/package-kind';

/** One package on the licenses card: its kind, name, license and the builds
 * that ship it, opening onto its details. */
export function LicenseRow({ pkg, onOpen }: Readonly<{ pkg: ShippedPackage; onOpen: () => void }>) {
  const t = useT();
  const where = pkg.surfaces.map((surface) => t(SURFACE[surface])).join(', ');
  const hint = `${pkg.license ?? t('licenses.unknown')} · ${where}`;
  return (
    <ListRow.Root icon={PACKAGE_KIND[pkg.kind].icon} onPress={onOpen}>
      <ListRow.Label>{pkg.name}</ListRow.Label>
      <ListRow.Hint lines={1}>{hint}</ListRow.Hint>
      {pkg.version ? (
        <ListRow.Trailing>
          <Text variant="meta" color="textMuted" font="mono">
            {pkg.version}
          </Text>
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
