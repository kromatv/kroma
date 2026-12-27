import { issuesUrl, licenseUrl } from '@kromatv/core';
import { useFormat, useT } from '@kromatv/ui';
import { ListRow, Section, Text } from '@kromatv/ui/kit';
import type { ModuleAbout, StoreCatalog } from '@kromatv/client/modules';
import type { Translate } from '@kromatv/i18n';
import { sourceName } from '#admin/features/modules/module-identity';
import { readableRange } from '#admin/features/modules/module-refusal';
import type { KnownModule } from '#admin/features/modules/module-relations';
import { SHELF, shelfOf } from '#admin/features/modules/module-shelves';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';

interface InfoProps {
  module: KnownModule;
  about: ModuleAbout;
  catalog: StoreCatalog | null;
}

interface Fact {
  label: string;
  value: string | null | undefined;
}

function versionOf({ installed, entry }: KnownModule): string | undefined {
  return installed?.version ?? entry?.version;
}

function signerOf({ module, catalog }: InfoProps): string | null | undefined {
  const { installed, entry } = module;
  const key = installed?.origin?.signer ?? entry?.signer;
  return key && catalog?.kromaKeys.includes(key) ? `KROMA · ${key}` : key;
}

function serverRange({ installed, entry }: KnownModule): string | null {
  const range = (entry?.engines ?? installed?.engines)?.server;
  return range ? `KROMA ${readableRange(range)}` : null;
}

function factsOf(props: InfoProps, t: Translate): Fact[] {
  const { module, about } = props;
  const { id, entry } = module;
  return [
    { label: t('admin.moduleStore.developer'), value: about.author },
    { label: t('admin.modulesVersion'), value: versionOf(module) },
    { label: t('admin.moduleStore.category'), value: t(SHELF[shelfOf(about.category)].title) },
    { label: t('admin.modulesSource'), value: entry ? sourceName(t, entry.source) : null },
    { label: t('admin.modulesMinServer'), value: serverRange(module) },
    { label: t('admin.moduleStore.license'), value: about.license },
    { label: t('admin.moduleStore.identifier'), value: id },
    { label: t('admin.moduleStore.signature'), value: signerOf(props) },
  ];
}

function useInstalledOn({ installed }: KnownModule): string | null {
  const fmt = useFormat();
  const at = installed?.origin?.installedAt;
  return at ? fmt.elapsed(at * 1000) : null;
}

function FactRow({ label, value }: Readonly<Fact>) {
  return (
    <ListRow.Root size="sm">
      <ListRow.Label>
        <Text variant="meta" color="textMuted">
          {label}
        </Text>
      </ListRow.Label>
      <ListRow.Trailing shrink>
        <Text variant="meta" lines={2}>
          {value}
        </Text>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** What there is to know of a module before trusting it: who made it, its
 *  version, where it comes from, what it needs, its licence and the key that
 *  signed it. */
export function ModuleInfo(props: Readonly<InfoProps>) {
  const t = useT();
  const installedOn = useInstalledOn(props.module);
  const facts = [
    ...factsOf(props, t),
    { label: t('admin.modulesInstalled'), value: installedOn },
  ].filter(({ value }) => Boolean(value));
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.moduleStore.information')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {facts.map((fact) => (
          <FactRow key={fact.label} {...fact} />
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}

const LINK_ICON = {
  source: 'code',
  site: 'world',
  issues: 'bug',
  license: 'license',
} as const;

function linksOf({ repository, homepage, license }: ModuleAbout, t: Translate) {
  const links = [
    { icon: LINK_ICON.source, label: t('admin.moduleStore.sourceCode'), url: repository },
    { icon: LINK_ICON.site, label: t('admin.moduleStore.website'), url: homepage },
    {
      icon: LINK_ICON.issues,
      label: t('admin.moduleStore.report'),
      url: repository ? issuesUrl(repository) : null,
    },
    {
      icon: LINK_ICON.license,
      label: t('admin.moduleStore.readLicense'),
      url: license ? licenseUrl(license) : null,
    },
  ];
  return links.flatMap((link) => (link.url ? [{ ...link, url: link.url }] : []));
}

/** Where a module's source, its site, its bug reports and its licence are, as
 *  far as it says. Nothing for a module that says none. */
export function ModuleLinks({ about }: Readonly<{ about: ModuleAbout }>) {
  const t = useT();
  const { openPage } = useAdminPlatform();
  const links = linksOf(about, t);
  if (links.length === 0) {
    return null;
  }
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.moduleStore.links')}</Section.Title>
      </Section.Header>
      <ListRow.Group>
        {links.map(({ icon, label, url }) => (
          <ListRow.Root
            key={label}
            icon={icon}
            size="sm"
            chevron="external-link"
            onPress={() => openPage(url)}
          >
            <ListRow.Label>{label}</ListRow.Label>
          </ListRow.Root>
        ))}
      </ListRow.Group>
    </Section.Root>
  );
}
