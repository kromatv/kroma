import { type FlagValues, isFlagOn } from '@kromatv/client/flags';
import type { SectionLayout, SectionLayoutRequest } from '@kromatv/client/media';

/** The layouts that give a section of the home a shape of its own, as a client names them to the server. */
export const SHAPED_LAYOUTS = [
  'collection',
  'episodes',
  'stage',
  'because',
  'person',
  'mosaic',
  'dense',
  'lines',
  'ends',
  'shelf',
] as const satisfies readonly SectionLayoutRequest[];

export type ShapedLayout = (typeof SHAPED_LAYOUTS)[number];

const SHAPED: ReadonlySet<SectionLayout> = new Set(SHAPED_LAYOUTS);

/** Whether `layout` is one of the {@link SHAPED_LAYOUTS}. */
export const isShaped = (layout: SectionLayout): layout is ShapedLayout => SHAPED.has(layout);

/** `always` and the {@link SHAPED_LAYOUTS}, each once. */
export const withShapes = (
  always: readonly SectionLayoutRequest[],
): readonly SectionLayoutRequest[] => [...new Set([...always, ...SHAPED_LAYOUTS])];

/** What a client asks the home for: the layouts it has `always` drawn, and the shaped ones for an
 *  account that has them. */
export function homeLayouts(
  always: readonly SectionLayoutRequest[],
  flags: FlagValues | undefined,
): readonly SectionLayoutRequest[] {
  return isFlagOn('newLayouts', flags) ? withShapes(always) : always;
}
