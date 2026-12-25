import { Manifest } from '@kromatv/registry';
import { z } from 'zod';

// Data URIs only: the site asks nothing of another host.
const Icon = z
  .string()
  .nullish()
  .transform((v) => (v?.startsWith('data:image/') ? v : null));

const Entry = Manifest.extend({
  id: z.string().nonempty(),
  name: z.string().default(''),
  version: z.string().default(''),
  icon: Icon,
});
export const Catalog = z.object({
  generatedAt: z.string().nullish(),
  modules: z.array(Entry).default([]),
});
export type Catalog = z.infer<typeof Catalog>;
