import type { StoreModule, StoreRefusal } from '@kromatv/client/modules';
import type { MessageKey, TVars } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';

type Translate = ReturnType<typeof useT>;

const BARE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** A semver range as a reader writes it: a bare version is a floor, `>=` and `<=` are symbols. */
export function readableRange(range: string): string {
  const trimmed = range.trim();
  if (BARE.test(trimmed)) {
    return `≥ ${trimmed}`;
  }
  return trimmed.replaceAll(/>=\s*/g, '≥ ').replaceAll(/<=\s*/g, '≤ ');
}

/** The installed version is the catalog's own, and this server refuses it. */
export function refusedAsInstalled(m: StoreModule): boolean {
  return !m.compatible && m.installedVersion === m.version;
}

const installedAhead = (m: Judged) =>
  !!m.installedVersion && !m.updateBlocked && m.installedVersion !== m.version;

type Kind = StoreRefusal['kind'];
type Refusal<K extends Kind> = Extract<StoreRefusal, { kind: K }>;

/** What says a refusal: alone, and of the update it stops. */
type Said = readonly [alone: MessageKey, ofUpdate: MessageKey];

const SIGNATURE: Record<Refusal<'signature'>['problem'], MessageKey> = {
  unsigned: 'admin.modulesRefusalUnsigned',
  unreadable: 'admin.modulesRefusalSignature',
  mismatched: 'admin.modulesRefusalSignature',
  otherKey: 'admin.modulesRefusalOtherKey',
  otherThanInstalled: 'admin.moduleStore.refusalOtherThanInstalled',
};

const SAID: Record<Exclude<Kind, 'engine' | 'schema' | 'signature'>, Said> = {
  unknownEngine: ['admin.modulesRefusalUnknownEngine', 'admin.modulesRefusalUpdateUnknownEngine'],
  interface: ['admin.modulesRefusalInterface', 'admin.modulesRefusalUpdateInterface'],
  coreSchema: ['admin.modulesRefusalCoreSchema', 'admin.modulesRefusalUpdateCoreSchema'],
  coreTable: ['admin.modulesRefusalCoreTable', 'admin.modulesRefusalUpdateCoreTable'],
  native: ['admin.modulesRefusalNative', 'admin.modulesRefusalUpdateNative'],
  needed: ['admin.moduleStore.refusalNeeded', 'admin.moduleStore.refusalNeeded'],
};

function saidOf(refusal: StoreRefusal): Said {
  switch (refusal.kind) {
    case 'engine':
      return refusal.engine === 'server'
        ? ['admin.modulesRefusalEngine', 'admin.modulesRefusalUpdate']
        : ['admin.modulesRefusalEngineOther', 'admin.modulesRefusalUpdateEngineOther'];
    case 'schema':
      return refusal.built > refusal.speaks
        ? ['admin.modulesRefusalSchemaNewer', 'admin.modulesRefusalUpdateSchemaNewer']
        : ['admin.modulesRefusalSchema', 'admin.modulesRefusalUpdateSchema'];
    case 'signature':
      return [SIGNATURE[refusal.problem], 'admin.modulesRefusalUpdateSignature'];
    default:
      return SAID[refusal.kind];
  }
}

function valuesOf(refusal: StoreRefusal | null | undefined): TVars {
  if (refusal?.kind === 'needed') {
    return { list: refusal.by.join(', ') };
  }
  return refusal?.kind === 'engine'
    ? { ...refusal, range: readableRange(refusal.range) }
    : { ...refusal };
}

type Judged = Pick<StoreModule, 'version' | 'compatible' | 'reason' | 'refusal'> &
  Partial<Pick<StoreModule, 'installedVersion' | 'updateBlocked'>>;

/**
 * What stands between a catalog entry, or one version of a module, and this
 * server, worded in the reader's language: the refusal of the entry itself, or
 * of its update when an older version is already installed and running. Null
 * when nothing does, and when the installed version is ahead of the catalog's.
 */
export function refusalText(m: Judged | undefined, t: Translate): string | null {
  if (!m || m.compatible || installedAhead(m)) {
    return null;
  }
  const { refusal, version, reason = null } = m;
  if (!refusal) {
    return reason;
  }
  const [alone, ofUpdate] = saidOf(refusal);
  return t(m.updateBlocked ? ofUpdate : alone, { ...valuesOf(refusal), version });
}

/** {@link refusalText} in the reader's language. */
export function useRefusalText(m: StoreModule | undefined): string | null {
  return refusalText(m, useT());
}

/**
 * When this server refuses the registry's newest version of a module and the
 * entry is an older one that runs instead, which newer version exists and what
 * it needs, in the reader's language. Null when the entry is the newest.
 */
export function newestText(m: StoreModule | undefined, t: Translate): string | null {
  if (!m?.newest) {
    return null;
  }
  const { refusal, version: newest } = m.newest;
  return t(saidOfNewest(refusal), { ...valuesOf(refusal), newest, version: m.version });
}

function saidOfNewest(refusal: StoreRefusal | null | undefined): MessageKey {
  if (refusal?.kind === 'engine' && refusal.engine === 'server') {
    return 'admin.modulesNewestNeedsServer';
  }
  return refusal?.kind === 'coreSchema'
    ? 'admin.modulesNewestNeedsCore'
    : 'admin.modulesNewestRefused';
}

/** {@link newestText} in the reader's language. */
export function useNewestText(m: StoreModule | undefined): string | null {
  return newestText(m, useT());
}
