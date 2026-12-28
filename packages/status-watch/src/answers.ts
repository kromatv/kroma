import { z } from 'zod';

/** A service that says of itself that it is well. */
export const Healthy = z.object({ ok: z.literal(true) });

/** A service made of parts, each of them well. */
export const AllReady = z.record(z.string(), z.literal(true)).refine((parts) => parts.ok);

/** The module catalog, with something in it. */
export const Catalog = z.object({ modules: z.array(z.object({ id: z.string() })).min(1) });

/** The Synology package source, with something in it. */
export const Sources = z.object({ packages: z.array(z.object({ link: z.url() })).min(1) });

/** The file the desktop app reads to know whether it is up to date. */
export const Release = z.object({ version: z.string().nonempty() });

/** The file an iPhone reads to know which app opens the links of a site. */
export const AppClaims = z.object({
  applinks: z.object({ details: z.array(z.object({ appIDs: z.array(z.string()).min(1) })).min(1) }),
});
