import { z } from 'zod';

// https at the boundary: every URL here goes into a prerendered page.
const Https = z.url({ protocol: /^https$/ });

const Asset = z.object({
  name: z.string().nonempty(),
  size: z.number().int().positive(),
  browser_download_url: Https,
  // An asset from before GitHub had the field carries none.
  digest: z.string().nullish(),
  // A rolling tag's `published_at` is when it was first cut.
  created_at: z.string().nullish(),
});
export type Asset = z.infer<typeof Asset>;

export const Release = z.object({
  tag_name: z.string().nonempty(),
  body: z.string().nullish(),
  draft: z.boolean().default(false),
  prerelease: z.boolean().default(false),
  published_at: z.string().nullish(),
  html_url: Https,
  assets: z.array(Asset).default([]),
});
export type Release = z.infer<typeof Release>;

/** The releases endpoint answers with an array; a bad entry drops rather than
 *  failing the whole feed, so one malformed release cannot empty the archive. */
export const Feed = z
  .array(z.unknown())
  .transform((entries) =>
    entries.map((entry) => Release.safeParse(entry)).flatMap((r) => (r.success ? [r.data] : [])),
  );
