import { picture } from '#site/lib/pictures';
import { SCENES } from '#site/lib/reel';

/** What KROMA shows over each film of the reel, in the same order. */
export const MENUS = SCENES.map(({ id }) => picture(`menu-${id}`));
