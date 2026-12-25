import { z } from 'zod';
import type { AscEditor } from '../testflight/asc-client';
import { PLATFORMS, type PlatformFolder } from './listing';

const EDITABLE = new Set([
  'PREPARE_FOR_SUBMISSION',
  'DEVELOPER_REJECTED',
  'REJECTED',
  'METADATA_REJECTED',
  'INVALID_BINARY',
]);

const PUBLISHED = new Set(['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION']);

const Version = z.object({
  id: z.string(),
  attributes: z.object({ versionString: z.string(), appVersionState: z.string() }),
});

const Versions = z.object({ data: z.array(Version) });

/** One platform of the app on the App Store. */
export interface StorePage {
  app: string;
  platform: PlatformFolder;
}

/** A version of the app on one platform, and how far it is on its way to the store. */
export interface StoreVersion {
  id: string;
  name: string;
  state: string;
}

const shape = ({ id, attributes }: z.infer<typeof Version>): StoreVersion => ({
  id,
  name: attributes.versionString,
  state: attributes.appVersionState,
});

/** Whether Apple still lets a page or a version in `state` change. */
export const isEditable = (state: string) => EDITABLE.has(state);

async function versions(asc: AscEditor, page: StorePage): Promise<StoreVersion[]> {
  const platform = PLATFORMS[page.platform];
  const path = `apps/${page.app}/appStoreVersions?filter[platform]=${platform}&limit=50`;
  return (await asc.get(path, Versions)).data.map(shape);
}

/** The version of `page` that is not submitted yet, or null when Apple has every one. */
export async function openVersion(asc: AscEditor, page: StorePage): Promise<StoreVersion | null> {
  return (await versions(asc, page)).find((v) => isEditable(v.state)) ?? null;
}

async function create(asc: AscEditor, page: StorePage, name: string): Promise<StoreVersion> {
  const body = {
    data: {
      type: 'appStoreVersions',
      attributes: {
        platform: PLATFORMS[page.platform],
        versionString: name,
        releaseType: 'AFTER_APPROVAL',
      },
      relationships: { app: { data: { type: 'apps', id: page.app } } },
    },
  };
  return shape((await asc.create('appStoreVersions', body, z.object({ data: Version }))).data);
}

async function rename(asc: AscEditor, open: StoreVersion, name: string): Promise<StoreVersion> {
  const attributes = { versionString: name, releaseType: 'AFTER_APPROVAL' };
  await asc.patch(`appStoreVersions/${open.id}`, {
    data: { type: 'appStoreVersions', id: open.id, attributes },
  });
  return { ...open, name };
}

/**
 * The version `name` of `page`: the one Apple has under that name, else the
 * open one renamed, else a new one. It goes public as soon as Apple approves
 * it. `update` says whether the store already shows an earlier one.
 */
export async function prepareVersion(
  asc: AscEditor,
  page: StorePage,
  name: string,
): Promise<{ version: StoreVersion; update: boolean }> {
  const all = await versions(asc, page);
  const update = all.some((v) => PUBLISHED.has(v.state));
  const sent = all.find((v) => v.name === name && !isEditable(v.state));
  if (sent) {
    return { version: sent, update };
  }
  const open = all.find((v) => isEditable(v.state));
  const version = await (open ? rename(asc, open, name) : create(asc, page, name));
  return { version, update };
}
