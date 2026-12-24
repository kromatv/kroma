import {
  Color,
  Group,
  Mesh,
  QuadraticBezierCurve3,
  ShaderMaterial,
  TubeGeometry,
  Uniform,
  type Vector3,
} from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { TIME } from '#site/lib/scene/time';

const VERTEX = /* glsl */ `
centroid varying float vAlong;
centroid varying vec3 vNormal;
void main() {
  vAlong = uv.x;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColors[6];
uniform float uTime;
uniform float uSoft;
uniform float uStrength;
centroid varying float vAlong;
centroid varying vec3 vNormal;

vec3 colorAt(float along) {
  float place = clamp(along, 0.0, 1.0) * 5.0;
  int one = int(min(4.0, floor(place)));
  return mix(uColors[one], uColors[one + 1], smoothstep(0.0, 1.0, place - float(one)));
}

float lightAt(float place, float pace) {
  float away = fract(place - pace * uTime);
  return exp(-22.0 * (1.0 - away)) + exp(-160.0 * away);
}

float hazeAt(float place, float pace) {
  float away = fract(place - pace * uTime + 0.5) - 0.5;
  return exp(-90.0 * away * away);
}

void main() {
  vec3 color = colorAt(vAlong);
  float light = lightAt(vAlong * 1.6, 0.28) + lightAt((1.0 - vAlong) * 1.6 + 0.4, 0.28);
  float facing = max(0.0, normalize(vNormal).z);
  vec3 thread = color * (0.8 + 0.8 * light) + vec3(0.8 * pow(min(light, 1.0), 3.0));
  float haze = hazeAt(vAlong * 1.6, 0.28) + hazeAt((1.0 - vAlong) * 1.6 + 0.4, 0.28);
  vec3 glow = color * (0.3 + 0.7 * haze) * 0.42 * pow(facing, 5.0);
  float ends = smoothstep(0.0, 0.06, vAlong) * smoothstep(1.0, 0.94, vAlong);
  vec3 seen = mix(thread * smoothstep(0.0, 0.6, facing), glow, uSoft);
  gl_FragColor = vec4(seen * ends * uStrength, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

const THIN = 0.013;
const GLOWING = 0.16;

/** A thread of light from one thing to another, over all that is between them. Light runs along it
 *  both ways. */
export class Arc extends Group {
  readonly strength = new Uniform(1);
  readonly #parts: readonly Mesh<TubeGeometry, ShaderMaterial>[];

  constructor(
    way: readonly [from: Vector3, over: Vector3, to: Vector3],
    colors: readonly string[],
  ) {
    super();
    const curve = new QuadraticBezierCurve3(...way);
    const shared = { uColors: new Uniform(colors.map((color) => new Color(color))) };
    this.#parts = [0, 1].map((soft) => {
      const material = new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms: { ...shared, uTime: TIME, uSoft: new Uniform(soft), uStrength: this.strength },
      });
      return new Mesh(new TubeGeometry(curve, 64, soft ? GLOWING : THIN, 8), material);
    });
    this.add(...this.#parts);
  }

  dispose(): void {
    for (const { geometry, material } of this.#parts) {
      geometry.dispose();
      material.dispose();
    }
  }
}
