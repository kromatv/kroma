import { z } from 'zod';
import type { AscEditor } from '../testflight/asc-client';
import type { PageTexts } from './listing';
import { isEditable } from './versions';

const Infos = z.object({
  data: z.array(z.object({ id: z.string(), attributes: z.object({ state: z.string() }) })),
});

const Localization = z.object({ id: z.string(), attributes: z.object({ locale: z.string() }) });

const Localizations = z.object({ data: z.array(Localization) });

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
  const open = infos.data.find((i) => isEditable(i.attributes.state));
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
