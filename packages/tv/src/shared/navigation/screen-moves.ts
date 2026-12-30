import type { AnchorRect } from '@kromatv/ui/kit';
import type { StackEntry } from './nav-stack';
import type { TvRoute } from './router';

/** Where the next screen is from the one shown: a page further in, the page behind, or the section
 *  before or after it in the top bar. */
export type Course = 'deeper' | 'back' | 'before' | 'after';

/** One screen giving way to another. */
export interface ScreenMove {
  from: StackEntry;
  to: StackEntry;
  course: Course;
  /** Where the picture of the title stands on the screen that has it in a row, when that picture
   *  is what moves. */
  box: AnchorRect | null;
}

/** How far a screen stands from its place, in px. */
export interface Away {
  x: number;
  y: number;
}

export const IN_PLACE: Away = { x: 0, y: 0 };

const ASIDE = 72;
const BELOW = 44;
const FLAT = 140;

const SECTIONS = ['home', 'films', 'series', 'genres', 'mylist'];

const COMES_FROM: Record<Course, Away> = {
  deeper: { x: 0, y: BELOW },
  back: { x: 0, y: -BELOW },
  after: { x: ASIDE, y: 0 },
  before: { x: -ASIDE, y: 0 },
};

function sectionOf(route: TvRoute): number {
  return SECTIONS.indexOf(route.name === 'grid' ? route.params.kind : route.name);
}

/** Whether `route` is one of the sections of the top bar. */
export const isSection = (route: TvRoute): boolean => sectionOf(route) >= 0;

function courseTo(from: StackEntry, to: StackEntry): Course {
  const [here, there] = [sectionOf(from.route), sectionOf(to.route)];
  if (here >= 0 && there >= 0 && here !== there) {
    return there > here ? 'after' : 'before';
  }
  return to.depth > from.depth ? 'deeper' : 'back';
}

/** The move from one screen to another, null when it is the same one. */
export function moveBetween(from: StackEntry, to: StackEntry): ScreenMove | null {
  return from.key === to.key ? null : { from, to, course: courseTo(from, to), box: null };
}

/** Where a screen stands just before it comes in. */
export const comesFrom = (course: Course): Away => COMES_FROM[course];

/** Where the screen it takes the place of goes, half as far the other way. */
export function goesTo(course: Course): Away {
  const { x, y } = COMES_FROM[course];
  return { x: -x / 2, y: -y / 2 };
}

/** Whether a control is tall enough to be the picture of a title, and not a button. */
export const isPicture = (box: AnchorRect | null): box is AnchorRect =>
  box !== null && box.height >= FLAT;

export const isTitle = ({ route }: StackEntry): boolean =>
  route.name === 'movie' || route.name === 'show';
