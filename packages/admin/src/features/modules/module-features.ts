import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '@kromatv/ui/kit';
import { type KnownModule, relationsOf } from '#admin/features/modules/module-relations';

/** Something KROMA does only with a module: the point the server calls, and
 *  how it is said to someone who never heard of points. */
export interface FeatureFace {
  point: string;
  title: MessageKey;
  hint: MessageKey;
  icon: IconName;
}

/** One such thing and the modules behind it: those the server holds, or those
 *  of its catalog that would bring it. */
export interface Feature extends FeatureFace {
  modules: readonly KnownModule[];
}

/** What the modules let KROMA do. */
export interface Features {
  /** What it does now, with the installed modules that do it. */
  held: readonly Feature[];
  /** What it could do, with the modules to install for it. */
  offered: readonly Feature[];
}

/** An installed module and the installed modules it works with. */
export interface Team {
  module: KnownModule;
  partners: readonly KnownModule[];
}

const FACES: readonly FeatureFace[] = [
  {
    point: 'trailer',
    title: 'admin.moduleStore.doTrailer',
    hint: 'admin.moduleStore.doTrailerHint',
    icon: 'movie',
  },
  {
    point: 'transcriber',
    title: 'admin.moduleStore.doTranscriber',
    hint: 'admin.moduleStore.doTranscriberHint',
    icon: 'badge-cc',
  },
  {
    point: 'embedder',
    title: 'admin.moduleStore.doEmbedder',
    hint: 'admin.moduleStore.doEmbedderHint',
    icon: 'sparkles',
  },
  {
    point: 'home-row',
    title: 'admin.moduleStore.doHomeRow',
    hint: 'admin.moduleStore.doHomeRowHint',
    icon: 'layout-list',
  },
  {
    point: 'acquisition',
    title: 'admin.moduleStore.doAcquisition',
    hint: 'admin.moduleStore.doAcquisitionHint',
    icon: 'download',
  },
  {
    point: 'network',
    title: 'admin.moduleStore.doNetwork',
    hint: 'admin.moduleStore.doNetworkHint',
    icon: 'shield-lock',
  },
  {
    point: 'network-policy',
    title: 'admin.moduleStore.doNetworkPolicy',
    hint: 'admin.moduleStore.doNetworkPolicyHint',
    icon: 'filter',
  },
  {
    point: 'importer',
    title: 'admin.moduleStore.doImporter',
    hint: 'admin.moduleStore.doImporterHint',
    icon: 'transfer-in',
  },
];

/** The points the server itself calls. */
export const SERVER_POINTS: ReadonlySet<string> = new Set(FACES.map(({ point }) => point));

function brings({ installed, entry }: KnownModule, point: string): boolean {
  return ((installed ?? entry)?.contributes ?? []).some((c) => c.point === point);
}

const isOffered = ({ installed, entry }: KnownModule) => !installed && entry?.compatible === true;

/** What KROMA does with the modules it holds, and what those of its catalog
 *  would add. A thing no module does, here or in the catalog, is left out. */
export function featuresOf(known: ReadonlyMap<string, KnownModule>): Features {
  const all = [...known.values()];
  const features = FACES.map((face) => {
    const bringing = all.filter((module) => brings(module, face.point));
    const held = bringing.filter(({ installed }) => installed);
    return { face, held, offered: bringing.filter(isOffered) };
  });
  return {
    held: features.flatMap(({ face, held }) =>
      held.length > 0 ? [{ ...face, modules: held }] : [],
    ),
    offered: features.flatMap(({ face, held, offered }) =>
      held.length === 0 && offered.length > 0 ? [{ ...face, modules: offered }] : [],
    ),
  };
}

/** The installed modules that work with others, each with those it needs or
 *  can use and the server holds. */
export function teamsOf(known: ReadonlyMap<string, KnownModule>): Team[] {
  return [...known.values()]
    .filter(({ installed }) => installed)
    .map((module) => {
      const { requires, worksWith } = relationsOf(module, known);
      const partners = [...requires, ...worksWith].filter(({ installed }) => installed);
      return { module, partners };
    })
    .filter(({ partners }) => partners.length > 0);
}
