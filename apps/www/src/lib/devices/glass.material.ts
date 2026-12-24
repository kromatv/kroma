import { Color, type Matrix4, Object3D, ShaderMaterial, Vector3 } from 'three';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { ONLY_LIGHT } from '#site/lib/scene/shaders';
import { type Box, BOXES } from '#site/lib/scene/studio';

const VERTEX = /* glsl */ `
varying vec3 vPlace;
varying vec3 vFacing;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  vFacing = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * place;
}`;

/** Metres over which the edge of a lamp is out of focus. */
const SOFT = 0.35;

function vector(...numbers: readonly number[]): string {
  return `vec${numbers.length}(${numbers.map((one) => one.toFixed(4)).join(', ')})`;
}

function placed({ at, turn = 0 }: Box): Matrix4 {
  const box = new Object3D();
  box.position.fromArray(at);
  box.lookAt(0, 0, 0);
  box.rotateZ(turn);
  box.updateMatrix();
  return box.matrix;
}

function seenIn(box: Box): string {
  const [across, up] = [new Vector3(), new Vector3()];
  placed(box).extractBasis(across, up, new Vector3());
  const place = [box.at, across, up, [box.wide / 2, box.tall / 2]].map((one) => vector(...one));
  const light = vector(...new Color(box.color).multiplyScalar(box.strength));
  return `light += lampIn(back, ${place.join(', ')}) * ${light};`;
}

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
varying vec3 vPlace;
varying vec3 vFacing;

float lampIn(vec3 ray, vec3 at, vec3 across, vec3 up, vec2 half2) {
  vec3 facing = cross(across, up);
  float way = dot(at - vPlace, facing) / dot(ray, facing);
  vec3 hit = vPlace + way * ray - at;
  vec2 on = abs(vec2(dot(hit, across), dot(hit, up)));
  vec2 there = 1.0 - smoothstep(half2 - ${SOFT}, half2 + ${SOFT}, on);
  return step(0.0, way) * there.x * there.y;
}

void main() {
  vec3 ray = normalize(vPlace - cameraPosition);
  vec3 facing = normalize(vFacing);
  vec3 back = reflect(ray, facing);
  float share = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(-ray, facing)), 5.0);
  vec3 light = vec3(0.0);
  ${BOXES.map(seenIn).join('\n  ')}
  light *= share;
  gl_FragColor = vec4(light / (1.0 + 22.0 * light), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** The glass over a screen: nothing but what it reflects of the lamps. */
export class GlassMaterial extends ShaderMaterial {
  constructor() {
    super({
      ...ONLY_LIGHT,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
  }
}
