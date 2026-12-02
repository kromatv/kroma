import {
  type LicenseSurface,
  type PackageLinkKind,
  packageLinks,
  type ShippedPackage,
} from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Button, Icon, type IconName, ListRow, Text } from '@kromatv/ui/kit';
import type { CSSProperties } from 'react';
import { OutsideLink } from '#web/shared/ui/outside-link.component';

const SURFACE: Record<LicenseSurface, MessageKey> = {
  server: 'licenses.server',
  web: 'licenses.web',
};

const SCROLLS: CSSProperties = { maxHeight: 360, overflowY: 'auto' };

const LINK: Record<PackageLinkKind, { icon: IconName; name: string | null }> = {
  npm: { icon: 'brand-npm', name: 'npm' },
  crates: { icon: 'brand-rust', name: 'crates.io' },
  github: { icon: 'brand-github', name: 'GitHub' },
  gitlab: { icon: 'brand-gitlab', name: 'GitLab' },
  source: { icon: 'external-link', name: null },
};

function PackageLinks({ pkg }: Readonly<{ pkg: ShippedPackage }>) {
  const t = useT();
  const links = packageLinks(pkg);
  if (links.length === 0) {
    return null;
  }
  return (
    <Box row wrap gap={8}>
      {links.map(({ kind, href }) => (
        <Button
          key={kind}
          variant="ghost"
          size="sm"
          icon={LINK[kind].icon}
          label={LINK[kind].name ?? t('licenses.source')}
          asChild
        >
          <OutsideLink to={href} />
        </Button>
      ))}
    </Box>
  );
}

function NoticeText({ text }: Readonly<{ text: string }>) {
  return (
    <Box radius="md" border="border" bg="tint/3" p={14}>
      <div style={SCROLLS}>
        <Text variant="meta" font="mono" color="textMuted">
          {text}
        </Text>
      </div>
    </Box>
  );
}

function LicenseNotice({ pkg }: Readonly<{ pkg: ShippedPackage }>) {
  const t = useT();
  return (
    <Box px={16} pb={16} gap={12}>
      <PackageLinks pkg={pkg} />
      {pkg.texts.length === 0 ? (
        <Text variant="meta" color="textMuted">
          {t('licenses.noText')}
        </Text>
      ) : null}
      {pkg.texts.map((text) => (
        <NoticeText key={text} text={text} />
      ))}
    </Box>
  );
}

/** One package on the licenses card: its name, license and the builds that
 * ship it, opening onto its source and its notice texts. */
export function LicenseRow({
  pkg,
  open,
  onToggle,
}: Readonly<{ pkg: ShippedPackage; open: boolean; onToggle: () => void }>) {
  const t = useT();
  const where = pkg.surfaces.map((surface) => t(SURFACE[surface])).join(', ');
  const hint = `${pkg.license ?? t('licenses.unknown')} · ${where}`;
  return (
    <>
      <ListRow.Root onPress={onToggle} expanded={open} chevron={false}>
        <ListRow.Label>{pkg.name}</ListRow.Label>
        <ListRow.Hint lines={1}>{hint}</ListRow.Hint>
        <ListRow.Trailing>
          {pkg.version ? (
            <Text variant="meta" color="textMuted" font="mono">
              {pkg.version}
            </Text>
          ) : null}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color="textDim" />
        </ListRow.Trailing>
      </ListRow.Root>
      {open ? <LicenseNotice pkg={pkg} /> : null}
    </>
  );
}
