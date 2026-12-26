import { z } from 'zod';
import { WebAddress } from './listing.ts';

/** A language as a manifest names it: `fr`, `pt-BR`. */
export const LanguageTag = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/, 'not a language');

const LONGEST_NOTE = 300;

/** What changed for the people who use a module, one sentence a day, by date. */
export const ModuleNews = z.record(z.iso.date(), z.string().nonempty().max(LONGEST_NOTE));
export type ModuleNews = z.infer<typeof ModuleNews>;

const MOST_SCREENSHOTS = 8;

/** The addresses of the pictures of its pages a module shows in a store. */
export const ModuleScreenshots = z.array(WebAddress.max(500)).max(MOST_SCREENSHOTS);
export type ModuleScreenshots = z.infer<typeof ModuleScreenshots>;

/** What a module says about itself in one language. A word left out reads in
 *  English, from the manifest's own field. */
export const ModuleWords = z.object({
  name: z.string().nullish(),
  description: z.string().nullish(),
  tagline: z.string().nullish(),
  news: ModuleNews.nullish(),
  screenshots: ModuleScreenshots.nullish(),
});
export type ModuleWords = z.infer<typeof ModuleWords>;

/** A module's words in each language it speaks besides English, by language. */
export const ModuleTranslations = z.record(LanguageTag, ModuleWords);
export type ModuleTranslations = z.infer<typeof ModuleTranslations>;
