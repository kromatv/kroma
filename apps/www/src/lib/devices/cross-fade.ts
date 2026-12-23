import { MathUtils, type Texture, Uniform } from 'three';

/** Two pictures for a shader, of which one gives way to the other little by little. */
export class CrossFade {
  readonly before = new Uniform<Texture | null>(null);
  /** The picture that is there, or on its way. */
  readonly shown = new Uniform<Texture | null>(null);
  /** How much of it is there, from 0 to 1. */
  readonly arrived = new Uniform(1);

  /** `pace` is how fast it comes, in shares of the way a second. */
  constructor(private readonly pace: number) {}

  /** Goes on with the picture that is given, or without one with the last. */
  show(picture: Texture | undefined, seconds: number): void {
    if (picture && picture !== this.shown.value) {
      this.before.value = this.shown.value ?? picture;
      this.shown.value = picture;
      this.arrived.value = 0;
    }
    this.arrived.value = MathUtils.damp(this.arrived.value, 1, this.pace, seconds);
  }
}
