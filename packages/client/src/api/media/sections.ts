import { z } from 'zod';
import { MediaCard, MovieHit, ShowHit } from './schemas';

export const SectionItem = z.discriminatedUnion('type', [MovieHit, ShowHit]);
export type SectionItem = z.infer<typeof SectionItem>;

/** How a home section asks to be drawn. A layout this client does not know
 * reads as a rail, which is how the server serves it to a client that did not
 * ask for it. */
export const SectionLayout = z
  .enum([
    'rail',
    'wide',
    'ranked',
    'spotlight',
    'collection',
    'hero',
    'episodes',
    'stage',
    'because',
    'person',
    'mosaic',
    'dense',
    'lines',
    'ends',
    'shelf',
  ])
  .default('rail')
  .catch('rail');
export type SectionLayout = z.infer<typeof SectionLayout>;

/** The layouts a client can name in `?layouts=`: everything but the rail every
 * client draws. */
export type SectionLayoutRequest = Exclude<SectionLayout, 'rail'>;

/** The episodes a show gained: the latest of them, how many, and when. */
export const SectionArrival = z.object({
  season: z.number(),
  episode: z.number(),
  count: z.number(),
  at: z.string(),
});
export type SectionArrival = z.infer<typeof SectionArrival>;

const LeadPerson = z.object({
  type: z.literal('person'),
  name: z.string(),
  tmdbId: z.number().nullish(),
  photo: z.string().nullish(),
  /** Whether they made these titles rather than played in them. */
  directs: z.boolean(),
  /** How many of their titles the library holds, seen or not. */
  held: z.number(),
  seen: z.number(),
});

const SectionRail = z.object({
  id: z.string(),
  title: z.string(),
  reason: z.string().nullish(),
  layout: SectionLayout,
  notes: z.record(z.string(), z.string()).default({}),
  arrivals: z.record(z.string(), SectionArrival).default({}),
});

export const Section = SectionRail.extend({ items: z.array(SectionItem) });
export type Section = z.infer<typeof Section>;

const SectionCard = z.discriminatedUnion('type', [
  z.object({ type: z.literal('movie'), item: MediaCard }),
  ShowHit,
]);

/** What a section starts from: a title the viewer watched, or somebody. */
export const SectionLead = z.discriminatedUnion('type', [
  z.object({ type: z.literal('title'), entry: SectionCard }),
  LeadPerson,
]);
export type SectionLead = z.infer<typeof SectionLead>;

/** A home rail as a poster grid draws it (`GET /api/home?view=card`): a movie
 * is its `MediaCard`, a show keeps its shape without cast or crew. */
export const CardSection = SectionRail.extend({
  lead: SectionLead.nullish().catch(null),
  items: z.array(SectionCard),
});
export type CardSection = z.infer<typeof CardSection>;
