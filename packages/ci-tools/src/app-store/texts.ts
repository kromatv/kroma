import { z } from 'zod';
import type { AscEditor } from '../testflight/asc-client';
import { PLATFORMS, type PageTexts, type PlatformFolder } from './listing';

const EDITABLE = new Set([
  'PREPARE_FOR_SUBMISSION',
  'DEVELOPER_REJECTED',
  'REJECTED',
  'METADATA_REJECTED',
  'INVALID_BINARY',
]);

const Versions = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      attributes: z.object({ versionString: z.string(), appVersionState: z.string() }),
    }),
  ),
});

const Infos = z.object({
  data: z.array(z.object({ id: z.string(), attributes: z.object({ state: z.string() }) })),
});

const Localization = z.object({ id: z.string(), attributes: z.object({ locale: z.string() }) });

const Localizations = z.object({ data: z.array(Localization) });

/** A version of the app whose page can still be changed. */
export interface OpenVersion {
  id: string;
  name: string;
}

/** The version of `platform` that is not submitted yet, or null when Apple has every one. */
export async function openVersion(
  asc: AscEditor,
  app: string,
  platform: PlatformFolder,
): Promise<OpenVersion | null> {
  const { data } = await asc.get(
    `apps/${app}/appStoreVersions?filter[platform]=${PLATFORMS[platform]}&limit=10`,
    Versions,
  );
  const open = data.find((v) => EDITABLE.has(v.attributes.appVersionState));
  return open ? { id: open.id, name: open.attributes.versionString } : null;
}

/** Writes one language of a version's page, adding the language when the page has none, and gives its id. */
export async function putTexts(
  asc: AscEditor,
  version: string,
  page: { locale: string; texts: PageTexts },
): Promise<string> {
  const { data } = await asc.get(
    `appStoreVersions/${version}/appStoreVersionLocalizations?limit=50`,
    Localizations,
  );
  const type = 'appStoreVersionLocalizations';
  const found = data.find((l) => l.attributes.locale === page.locale);
  if (found) {
    await asc.patch(`${type}/${found.id}`, {
      data: { type, id: found.id, attributes: page.texts },
    });
    return found.id;
  }
  const body = {
    data: {
      type,
      attributes: { locale: page.locale, ...page.texts },
      relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: version } } },
    },
  };
  return (await asc.create(type, body, z.object({ data: Localization }))).data.id;
}

/** Writes the line under the app's name. False when Apple has no open page in that language. */
export async function putSubtitle(
  asc: AscEditor,
  app: string,
  line: { locale: string; subtitle: string },
): Promise<boolean> {
  const infos = await asc.get(`apps/${app}/appInfos`, Infos);
  const open = infos.data.find((i) => EDITABLE.has(i.attributes.state));
  if (!open) {
    return false;
  }
  const { data } = await asc.get(
    `appInfos/${open.id}/appInfoLocalizations?limit=50`,
    Localizations,
  );
  const found = data.find((l) => l.attributes.locale === line.locale);
  if (!found) {
    return false;
  }
  const type = 'appInfoLocalizations';
  await asc.patch(`${type}/${found.id}`, {
    data: { type, id: found.id, attributes: { subtitle: line.subtitle } },
  });
  return true;
}
