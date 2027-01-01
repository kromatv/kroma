declare module 'virtual:kroma-modules' {
  import type { SiteCatalog } from '#site/lib/modules';

  /** The official module catalog, baked in at build time by `vite/modules.ts`. */
  export const catalog: SiteCatalog;
}

declare module 'virtual:kroma-releases' {
  import type { ChannelBuild } from '#site/lib/channels';
  import type { SiteRelease } from '#site/lib/releases';

  /** Every published release, newest version first, baked in at build time. */
  export const releases: SiteRelease[];

  /** The newest of them: what `/download`'s buttons hand over. */
  export const release: SiteRelease | null;

  /** Every build CI published that no release carries, newest first. */
  export const canary: ChannelBuild[];
}

declare module 'virtual:kroma-stores' {
  /** Whether Google Play shows KROMA to everyone, asked at build time by `vite/stores.ts`. */
  export const isOnGooglePlay: boolean;
}

declare module 'virtual:kroma-land' {
  /** Where land is, as `[lat, lng]` pairs in tenths of a degree, computed at
   * build time by `vite/land.ts`. `decodeLand` in `#site/lib/geo` reads it. */
  export const points: readonly number[];
}

declare module 'virtual:kroma-example' {
  import type { AppWord } from '#site/lib/developers/app-words';
  import type { SmallName, SourceFile } from '#site/lib/developers/example-files';
  import type { Lang } from '#site/lib/i18n';

  /** The files of the module the developer page builds, from `vite/example.ts`. */
  export const files: readonly SourceFile[];

  /** The files the page shows of each smaller module. */
  export const small: Readonly<Record<SmallName, readonly SourceFile[]>>;

  /** What that module says, by language and by key. */
  export const words: Readonly<Record<Lang, Readonly<Record<string, string>>>>;

  /** What the page borrows from the app, by language. */
  export const app: Readonly<Record<Lang, Readonly<Record<AppWord, string>>>>;

  /** Its icon, as an address. */
  export const icon: string;
}
