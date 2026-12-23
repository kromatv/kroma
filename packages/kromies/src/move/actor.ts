import { blend, blinking } from '../feeling/blend';
import type { Feeling } from '../feeling/feeling';
import { MOODS, type Mood } from '../feeling/moods';
import { blendPoses } from './blend';
import { MOVES, type MoveName } from './moves';
import type { Pose } from './pose';
import { smooth } from './time';

const CHANGE_SECONDS = 0.35;

/** What a body shows at one instant. */
export interface Shown {
  pose: Pose;
  feeling: Feeling;
}

/** Plays one move after another, and never jumps from one to the next. */
export class Actor {
  #mood: Mood;
  #move: MoveName;
  #time = 0;
  #changed = CHANGE_SECONDS;
  #from: Shown;
  #shown: Shown;

  constructor(mood: Mood, move: MoveName) {
    this.#mood = mood;
    this.#move = move;
    this.#shown = { pose: MOVES[move].pose(0), feeling: MOODS[mood] };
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

  step(seconds: number): Shown {
    const move = MOVES[this.#move];
    this.#time = (this.#time + seconds) % move.seconds;
    this.#changed = Math.min(CHANGE_SECONDS, this.#changed + seconds);
    const share = smooth(this.#changed / CHANGE_SECONDS);
    const pose = blendPoses(this.#from.pose, move.pose(this.#time), share);
    const feeling = blend(this.#from.feeling, MOODS[this.#mood], share);
    this.#shown = { pose, feeling };
    return { pose, feeling: blinking(feeling, pose.eyes ?? 1) };
  }
}
