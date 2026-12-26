import { formatDay, issuesUrl, licenseUrl } from '@kromatv/core';
import type { IconName } from '@kromatv/ui/kit/atoms/icon';
import { type Download, download } from '#site/lib/artifacts';
import type { ListedModule } from '#site/lib/listed-module';
import { shelfOf } from '#site/lib/shelves';
import { mb, shortHash } from '#site/lib/ui';

const READER = 'en-US';

/** One thing there is to know of a module. */
export interface Fact {
  label: string;
  value: string;
  icon?: IconName;
  /** What a copy button beside it hands over, where the fact is one to copy. */
  copy?: string;
}

/** One address a module gives. */
export interface ModuleLink {
  label: string;
  icon: IconName;
  url: string;
}

type Said<T> = Omit<T, 'value'> & { value: string | null | undefined };

const known = (facts: readonly Said<Fact>[]): Fact[] =>
  facts.flatMap((fact) => (fact.value ? [{ ...fact, value: fact.value }] : []));

/** A day as the site writes it, or `null` for a date it cannot read. */
export const dayOf = (date: string | null | undefined): string | null =>
  formatDay(date?.slice(0, 10), READER);

const AT_LEAST = /^>=\s*(\S+)$/;

function serverOf({ engines }: ListedModule): string | null {
  const range = engines?.server;
  if (!range) {
    return null;
  }
  const floor = AT_LEAST.exec(range)?.[1];
  return floor ? `KROMA ${floor} or later` : `KROMA ${range}`;
}

const digestOf = (file: Download | null): Said<Fact> => ({
  label: 'Checksum (sha256)',
  value: file?.sha256 ? shortHash(file.sha256) : null,
  copy: file?.sha256 ?? undefined,
});

/** The few facts that settle a choice, for the line under a module's name. */
export function headlinesOf(module: ListedModule): Fact[] {
  const { title, icon } = shelfOf(module);
  return known([
    { label: 'Category', value: title, icon },
    { label: 'Version', value: module.version },
    { label: 'Size', value: mb(download(module)?.size) },
    { label: 'Developer', value: module.author },
    { label: 'Requires', value: serverOf(module) },
  ]);
}

/** What there is to know of a module before trusting it. `released` is the day
 *  its version came out. */
export function factsOf(module: ListedModule, released: string | undefined): Fact[] {
  return known([
    { label: 'Developer', value: module.author },
    { label: 'Version', value: module.version },
    { label: 'Released', value: dayOf(released) },
    { label: 'Requires', value: serverOf(module) },
    { label: 'License', value: module.license },
    { label: 'Identifier', value: module.id, copy: module.id },
    digestOf(download(module)),
  ]);
}

/** Where a module's source, its site, its bug reports and its licence are, as
 *  far as it says. */
export function linksOf({ repository, homepage, license }: ListedModule): ModuleLink[] {
  const links: readonly (Omit<ModuleLink, 'url'> & { url: string | null | undefined })[] = [
    { label: 'Source code', icon: 'code', url: repository },
    { label: 'Website', icon: 'world', url: homepage },
    { label: 'Report a problem', icon: 'bug', url: repository ? issuesUrl(repository) : null },
    { label: 'Read the license', icon: 'license', url: license ? licenseUrl(license) : null },
  ];
  return links.flatMap((link) => (link.url ? [{ ...link, url: link.url }] : []));
}
