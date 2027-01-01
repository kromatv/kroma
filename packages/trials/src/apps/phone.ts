import type { TrialApp } from './app';

/** A rectangle of the screen, in the units a finger is put down in. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Something on a screen, by the name it gives to a screen reader. */
export interface Thing {
  readonly name: string;
  readonly place: Place;
}

/** A point of the screen, in the units a finger is put down in. */
export type Point = Pick<Place, 'x' | 'y'>;

/** An app used with a finger, on a phone or a tablet. */
export interface Phone extends TrialApp {
  /** The host the phone reaches this computer at. */
  readonly computer: string;
  /** Everything on screen, what is in front last. */
  things(): Promise<Thing[]>;
  tap(place: Place): Promise<void>;
  /** Draws a finger across the screen, quickly. */
  drag(from: Point, to: Point): Promise<void>;
  /** Draws the page up by most of the screen. */
  scroll(): Promise<void>;
  /** Types in the field that is open. */
  type(text: string): Promise<void>;
  /** Takes the last `letters` out of the field that is open. */
  erase(letters: number): Promise<void>;
  /** Presses the key that ends the field, which often sends the form. */
  enter(): Promise<void>;
  back(): Promise<void>;
  /** Opens a link, as another app or a message would. */
  follow(link: string): Promise<void>;
}

/** Where a finger goes to press what is at a place. */
export function middleOf({ x, y, width, height }: Place): Point {
  return { x: x + width / 2, y: y + height / 2 };
}
