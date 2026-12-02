import type { LicenseSurface, PackageKind, PackageLinkKind } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';

/** How the licenses card names and draws each kind of package. */
export const PACKAGE_KIND: Record<PackageKind, { label: MessageKey; icon: IconName }> = {
  crate: { label: 'licenses.crate', icon: 'brand-rust' },
  npm: { label: 'licenses.npm', icon: 'brand-npm' },
  asset: { label: 'licenses.asset', icon: 'typography' },
};

/** The name of each build a package can ship in. */
export const SURFACE: Record<LicenseSurface, MessageKey> = {
  server: 'licenses.server',
  web: 'licenses.web',
};

/** The glyph and the name of each page a package links to. A plain source has
 * no name of its own and reads as the interface's "Source". */
export const PACKAGE_LINK: Record<PackageLinkKind, { icon: IconName; name: string | null }> = {
  npm: { icon: 'brand-npm', name: 'npm' },
  crates: { icon: 'brand-rust', name: 'crates.io' },
  github: { icon: 'brand-github', name: 'GitHub' },
  gitlab: { icon: 'brand-gitlab', name: 'GitLab' },
  source: { icon: 'external-link', name: null },
};
