import { BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Uniform } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import type { Spot } from '#site/lib/house/plan';
import type { Stream } from '#site/lib/house/stream';

const VERTEX = /* glsl */ `
attribute vec4 parcel;
attribute vec3 tint;
attribute float wide;
uniform float uTall;
varying vec4 vLight;
void main() {
  vLight = vec4(tint, parcel.w);
  vec4 seen = viewMatrix * vec4(parcel.xyz, 1.0);
  gl_PointSize = wide * projectionMatrix[1][1] * uTall / (2.0 * -seen.z);
  gl_Position = projectionMatrix * seen;
  vec4 nearer = projectionMatrix * (seen + vec4(0.0, 0.0, 0.3, 0.0));
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}`;

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
varying vec4 vLight;
void main() {
  float far = 2.0 * length(gl_PointCoord - 0.5);
  float glow = exp(-7.0 * far * far) * (1.0 - smoothstep(0.7, 1.0, far));
  float core = exp(-60.0 * far * far);
  gl_FragColor = vec4((vLight.rgb * glow * 0.7 + vec3(core)) * vLight.a, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

function attribute(numbers: readonly number[], each: number): BufferAttribute {
  return new BufferAttribute(new Float32Array(numbers), each);
}

const WIDE = 0.42;

const LANTERN = { color: new Color('#ffcf8f'), wide: 1.1, light: 0.42 };

/** The light around each parcel, in the air, and around the lantern outside. */
export class Halos extends Points<BufferGeometry, ShaderMaterial> {
  private readonly parcels: BufferAttribute;
  private readonly tall = new Uniform(1);

  constructor(streams: readonly Stream[], lantern: Spot) {
    const lights = streams.flatMap(({ parcels, color }) => parcels.map(() => color));
    const tints = [...lights, LANTERN.color].flatMap((color) => color.toArray());
    const sizes = [...lights.map(() => WIDE), LANTERN.wide];
    const parcels = attribute(
      [...lights.flatMap(() => [0, 0, 0, 0]), ...lantern, LANTERN.light],
      4,
    );
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', attribute(tints, 3));
    geometry.setAttribute('tint', attribute(tints, 3));
    geometry.setAttribute('wide', attribute(sizes, 1));
    geometry.setAttribute('parcel', parcels);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    });
    super(geometry, material);
    material.uniforms.uTall = this.tall;
    this.parcels = parcels;
    this.frustumCulled = false;
    this.renderOrder = 5;
  }

  /** Follows the parcels, in a picture `tall` pixels high. */
  step(streams: readonly Stream[], tall: number): void {
    const now = streams.flatMap(({ parcels }) => parcels);
    now.forEach((parcel, index) => parcel.toArray(this.parcels.array, 4 * index));
    this.parcels.needsUpdate = true;
    this.tall.value = tall;
  }
}
