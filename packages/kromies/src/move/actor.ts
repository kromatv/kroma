import { blend, blinking } from '../feeling/blend';
import type { Feeling } from '../feeling/feeling';
import { MOODS, type Mood } from '../feeling/moods';
import { blendStances } from './blend';
import { MOVES, type MoveName } from './moves';
import { type Hand, type Move, type Stance, stanceOf } from './pose';
import { smooth } from './time';

const CHANGE_SECONDS = 0.35;

/** What a body shows at one instant. */
export interface Shown {
  pose: Stance;
  feeling: Feeling;
  /** The hand that the move keeps for what it holds. */
  holds?: Hand;
}

/** Plays one move after another, and never jumps from one to the next. */
export class Actor {
  #mood: Mood;
  #move: MoveName;
  #time: number;
  #changed = CHANGE_SECONDS;
  #from: Shown;
  #shown: Shown;

  /** It has done its first move for `since` seconds, so that two of them do not blink as one. */
  constructor(mood: Mood, move: MoveName, since = 0) {
    this.#mood = mood;
    this.#move = move;
    this.#time = since;
    this.#shown = { pose: stanceOf(MOVES[move].pose(since)), feeling: MOODS[mood] };
    this.#from = this.#shown;
  }

  /** The mood and the move to go to, from wherever the body is now. */
  play(mood: Mood, move: MoveName): void {
    if (mood === this.#mood && move === this.#move) {
      return;
    }
    this.#time = move === this.#move ? this.#time : 0;
    this.#mood = mood;
    this.#move = move;
    this.#from = this.#shown;
    this.#changed = 0;
  }

  /** How long it has done what it does. */
  get seconds(): number {
    return this.#time;
  }

  step(seconds: number): Shown {
    const move: Move = MOVES[this.#move];
    this.#time += seconds;
    this.#changed = Math.min(CHANGE_SECONDS, this.#changed + seconds);
    const share = smooth(this.#changed / CHANGE_SECONDS);
    const pose = blendStances(
      this.#from.pose,
      stanceOf(move.pose(this.#time % move.seconds)),
      share,
    );
    const feeling = blend(this.#from.feeling, MOODS[this.#mood], share);
    this.#shown = { pose, feeling };
    return { pose, feeling: blinking(feeling, pose.eyes), holds: move.holds };
  }
}
