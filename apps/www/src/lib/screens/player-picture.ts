import { ShaderMaterial, type Texture, Uniform, Vector3 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { FLAT_VERTEX } from '#site/lib/scene/shaders';

const FRAGMENT = /* glsl */ `
uniform sampler2D uFilm;
uniform vec3 uOutline;
uniform float uDone;
uniform float uOn;
uniform float uBar;
varying vec2 vAt;
const float SHOT = 960.0 / 402.0;
const vec3 AMBER = vec3(0.93, 0.47, 0.05);

float inside(vec2 at, vec2 half2, float round) {
  vec2 corner = abs(at) - half2 + round;
  float off = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - round;
  return 1.0 - smoothstep(-fwidth(off), 0.0, off);
}

void main() {
  vec2 size = uOutline.xy / uOutline.y;
  vec2 at = (vAt - 0.5) * size;
  float shape = size.x;
  vec2 film = vec2(at.x / size.x, at.y * SHOT / shape);
  vec3 color = abs(film.y) < 0.5 ? sRGBTransferEOTF(texture2D(uFilm, film + 0.5)).rgb : vec3(0.0);
  float low = smoothstep(0.1, -0.5, at.y);
  color *= 1.0 - 0.75 * low * uBar;
  vec2 bar = at - vec2(0.0, -0.4);
  float half2 = 0.44 * size.x;
  float line = inside(bar, vec2(half2, 0.0085), 0.0085);
  float done = 2.0 * half2 * uDone - half2;
  float knob = inside(bar - vec2(done, 0.0), vec2(0.021), 0.021);
  color = mix(color, bar.x < done ? AMBER : vec3(0.22), line * uBar);
  color = mix(color, vec3(1.0), knob * uBar);
  float there = inside(at, 0.5 * size, uOutline.z / uOutline.y);
  gl_FragColor = vec4(1.1 * color * uOn, there);
  #include <colorspace_fragment>
}`;

/** Where a film is and how it is shown. Each goes from 0 to 1. */
export interface Playing {
  /** How much of the film is behind. */
  done: number;
  /** How bright the screen is. */
  on: number;
  /** How much of the bar that says where the film is can be seen. */
  bar: number;
}

/** The screen of a device on which KROMA plays a film. */
export class PlayerPicture extends ShaderMaterial {
  private readonly done = new Uniform(0.4);
  private readonly on = new Uniform(1);
  private readonly bar = new Uniform(1);

  constructor(film: Texture, { wide, tall, round }: Outline) {
    super({ vertexShader: FLAT_VERTEX, fragmentShader: FRAGMENT, transparent: true });
    this.uniforms = {
      uFilm: new Uniform(film),
      uOutline: new Uniform(new Vector3(wide, tall, round)),
      uDone: this.done,
      uOn: this.on,
      uBar: this.bar,
    };
  }

  /** Changes what is given and leaves the rest. */
  play({ done, on, bar }: Partial<Playing>): void {
    this.done.value = done ?? this.done.value;
    this.on.value = on ?? this.on.value;
    this.bar.value = bar ?? this.bar.value;
  }
}
