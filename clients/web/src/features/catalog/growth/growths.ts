import type { AnchorRect } from '@kromatv/ui/kit';
import { pressedTile, type TitleTile, tileOf } from './title-tile';

const PRESS_MS = 500;
const TITLE_PAGE = /^\/(movies|shows)\/([^/]+)$/;

/** A film or a series, by its page's address. */
export interface TitleAddress {
  path: string;
  kind: 'movie' | 'show';
  id: string;
}

/** The picture of a title on its way between a tile and the title's own page. */
export interface Growth {
  /** The visit of the title's page it goes to or comes from. */
  visit: string;
  way: 'in' | 'back';
  title: TitleAddress;
  tile: TitleTile;
  /** Whether the page gone back to still shows the tile. */
  home: boolean;
  /** Where the picture stands on the title's page, in the window's px. */
  frame: AnchorRect;
  /** The page it goes to is drawn. */
  landed: boolean;
}

/** One page of the browser's history, as the router names it. */
export interface Place {
  pathname: string;
  state: { __TSR_key?: string; __TSR_index: number };
}

interface Move {
  fromLocation?: Place;
  toLocation: Place;
}

/** What follows the pictures of the titles from one page to the next. */
export interface Growths {
  /** The viewer pressed `target`. */
  press: (target: EventTarget | null) => void;
  /** The browser goes through its history, and may have drawn the move itself. */
  travel: (event: Pick<PopStateEvent, 'hasUAVisualTransition'>) => void;
  leave: (move: Move) => Growth | null;
  land: (growth: Growth) => Growth;
}

interface Follow {
  place: Place;
  way: Growth['way'];
  tile: TitleTile | null;
  frame: AnchorRect | null;
}

function titleAt({ pathname }: Place): TitleAddress | null {
  const [, section, id] = TITLE_PAGE.exec(pathname) ?? [];
  return id ? { path: pathname, id, kind: section === 'movies' ? 'movie' : 'show' } : null;
}

const visitOf = ({ pathname, state: { __TSR_key: key } }: Place) => key ?? pathname;

function follow({ place, way, tile, frame }: Follow): Growth | null {
  const title = titleAt(place);
  return title && tile && frame
    ? { visit: visitOf(place), way, title, tile, home: true, frame, landed: false }
    : null;
}

const stepsIn = ({ state: { __TSR_index: index } }: Place) => index;

function lastPress() {
  let last: { tile: TitleTile | null; at: number } = { tile: null, at: 0 };
  return {
    press: (target: EventTarget | null) => {
      last = { tile: pressedTile(target), at: performance.now() };
    },
    tile: () => (performance.now() - last.at < PRESS_MS ? last.tile : null),
  };
}

function land(growth: Growth): Growth {
  const { way, title, tile } = growth;
  const home = way === 'back' ? tileOf(title.path, tile) : tile;
  return { ...growth, tile: home ?? tile, home: home !== null, landed: true };
}

/** Reads each move for a picture to follow. `frameNow` measures where a title's page opens. */
export function createGrowths(frameNow: () => AnchorRect | null): Growths {
  const tiles = new Map<string, TitleTile>();
  const { press, tile: pressed } = lastPress();
  let drawn = false;

  const goIn = (place: Place) => {
    const growth = follow({ place, way: 'in', tile: pressed(), frame: frameNow() });
    if (growth) {
      tiles.set(growth.visit, growth.tile);
    }
    return growth;
  };

  const goBack = (place: Place) => {
    const tile = drawn ? null : (tiles.get(visitOf(place)) ?? null);
    const growth = follow({ place, way: 'back', tile, frame: frameNow() });
    return growth && scrollY < growth.frame.height / 2 ? growth : null;
  };

  const leave = ({ fromLocation, toLocation }: Move) => {
    if (!fromLocation) {
      return null;
    }
    return stepsIn(toLocation) < stepsIn(fromLocation) ? goBack(fromLocation) : goIn(toLocation);
  };

  const travel: Growths['travel'] = (event) => {
    drawn = event.hasUAVisualTransition;
  };

  return { press, travel, leave, land };
}
