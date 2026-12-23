import { Color, ShaderMaterial, type Texture, Uniform, Vector3, Vector4 } from 'three';
import type { Spot } from '#site/lib/house/plan';
import { MOST_PARCELS, type Stream } from '#site/lib/house/stream';

const VERTEX = /* glsl */ `
attribute vec4 color;
varying vec3 vPaint;
varying vec3 vFacing;
varying vec2 vAt;
varying vec3 vPlace;
void main() {
  vPaint = color.rgb * color.rgb;
  vAt = uv;
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  vFacing = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

/** Every sheet of light holds square roots, so that the dark parts keep their steps. */
const FRAGMENT = /* glsl */ `
uniform sampler2D uLamps;
uniform sampler2D uWays;
uniform sampler2D uScreens;
uniform vec3 uColors[4];
uniform vec4 uParcels[${4 * MOST_PARCELS}];
uniform vec4 uWelcome;
uniform vec3 uFilm;
uniform vec3 uLantern;
varying vec3 vPaint;
varying vec3 vFacing;
varying vec2 vAt;
varying vec3 vPlace;

float passing(int way) {
  float light = 0.0;
  for (int index = 0; index < ${MOST_PARCELS}; index++) {
    vec4 parcel = uParcels[way * ${MOST_PARCELS} + index];
    vec3 away = vPlace - parcel.xyz;
    light += parcel.w / (1.0 + 7.0 * dot(away, away));
  }
  return 0.1 + 1.5 * light;
}

vec3 from(int way, float seen) {
  return seen > 0.002 ? uColors[way] * seen * passing(way) : vec3(0.0);
}

vec3 lantern() {
  vec3 way = uLantern - vPlace;
  float far = dot(way, way);
  float facing = 0.15 + 0.85 * max(0.0, dot(normalize(vFacing), way / sqrt(far)));
  return vec3(1.0, 0.74, 0.46) * 1.9 * facing / (1.0 + far) * smoothstep(12.0, 4.0, far);
}

void main() {
  vec3 lamps = texture2D(uLamps, vAt).rgb;
  vec3 ways = texture2D(uWays, vAt).rgb;
  vec3 screens = texture2D(uScreens, vAt).rgb;
  ways *= ways * 4.2;
  screens *= screens * 2.4;
  vec3 light = vec3(0.86, 0.9, 1.0) * dot(lamps * lamps, vec3(0.3, 0.5, 0.2)) * 0.46;
  light += from(0, ways.r) + from(1, ways.g) + from(2, ways.b) + from(3, screens.r);
  light += screens.g * uFilm * (1.1 + 0.5 * uWelcome.x);
  light += screens.b * vec3(0.72, 0.84, 1.0) * (1.0 + 0.6 * max(uWelcome.y, uWelcome.z));
  light += lantern();
  float grey = dot(vPaint, vec3(0.3, 0.55, 0.15));
  vec3 paint = mix(vec3(0.05 + 0.3 * grey), vPaint, 0.12);
  vec3 seen = paint * light * 2.1;
  gl_FragColor = vec4(1.0 - exp(-seen * (1.0 + 0.35 * seen)), 1.0);
  #include <colorspace_fragment>
}`;

export interface Sheets {
  lamps: Texture;
  ways: Texture;
  screens: Texture;
}

/** The rooms, under the light that was computed for them: the lamps, and what every cable and
 *  every screen throws, as bright as it is now. */
export class RoomLight extends ShaderMaterial {
  private readonly welcome = new Uniform(new Vector4());
  private readonly film = new Uniform(new Color('#ffffff'));

  constructor({ lamps, ways, screens }: Sheets, streams: readonly Stream[], lantern: Spot) {
    super({ vertexShader: VERTEX, fragmentShader: FRAGMENT });
    this.uniforms = {
      uLamps: new Uniform(lamps),
      uWays: new Uniform(ways),
      uScreens: new Uniform(screens),
      uColors: new Uniform(streams.map(({ color }) => color)),
      uParcels: new Uniform(streams.flatMap(({ parcels }) => parcels)),
      uWelcome: this.welcome,
      uFilm: this.film,
      uLantern: new Uniform(new Vector3(...lantern)),
    };
  }

  /** Takes the light of the film that is on, and of what has just arrived. */
  step(streams: readonly Stream[], film: Color): void {
    this.welcome.value.fromArray(streams.map(({ welcome }) => welcome));
    this.film.value.copy(film);
  }
}
