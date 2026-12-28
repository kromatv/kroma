import { picture } from '#site/lib/pictures';
import { ofEachScene } from '#site/lib/reel';

/** What KROMA shows over each film of the reel, in the same order. */
export const MENUS = ofEachScene(({ id }) => picture(`menu-${id}`));
