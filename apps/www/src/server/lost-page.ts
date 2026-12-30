import { BASE_LOCALE, LOCALES } from '#site/lib/locales';

/** The built site, as the Worker reads it. */
export interface Assets {
  fetch: (request: Request) => Promise<Response>;
}

function pageFor(pathname: string): string {
  const locale = LOCALES.find((one) => `${pathname}/`.startsWith(`/${one}/`));
  return locale && locale !== BASE_LOCALE ? `/${locale}/404` : '/404';
}

/** The page of an address that leads nowhere, in the language of that address. Nothing on a site
 *  that is not built yet. */
export async function lostPage(request: Request, assets: Assets): Promise<Response | null> {
  const page = new URL(pageFor(new URL(request.url).pathname), request.url);
  const { ok, body, headers } = await assets.fetch(new Request(page));
  return ok ? new Response(body, { status: 404, headers }) : null;
}
