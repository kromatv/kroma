import { Color, MathUtils, Matrix4, Object3D, Uniform } from 'three';
import { type Stand, TABLET } from '#site/lib/devices/plan';
import { vivid } from '#site/lib/devices/vivid';
import { placeOf } from '#site/lib/offline/seats';
import { RECTANGLE_GLSL } from '#site/lib/scene/rectangle.glsl';

/** The tablet on the table beside the traveller. */
export const ON_THE_TRAY: Stand & { larger: number } = {
  at: placeOf({ row: 0, seat: 1, high: 0.406, ahead: 0.42 }),
  turn: -12,
  lean: 11,
  larger: 0.85,
};

function fromTheCabin({ at, turn, lean, larger }: typeof ON_THE_TRAY): Matrix4 {
  const tablet = new Object3D();
  tablet.position.set(...at);
  tablet.rotation.set(MathUtils.degToRad(-lean), MathUtils.degToRad(turn), 0, 'YXZ');
  tablet.scale.setScalar(larger);
  tablet.updateMatrix();
  return tablet.matrix.invert();
}

/** The light of the tablet, for the materials of the cabin. */
export const TABLET_LIGHT = {
  uFromTheCabin: new Uniform(fromTheCabin(ON_THE_TRAY)),
  uTablet: new Uniform(new Color('#000000')),
};

/** Takes the mean colour of the film that is on it. */
export function lightTheTray(film: Color): void {
  vivid(film, TABLET_LIGHT.uTablet.value).multiplyScalar(0.9);
}

/** `tabletOn(place)` is the light of the tablet on what is there. */
export const TABLET_GLSL = /* glsl */ `
${RECTANGLE_GLSL}
uniform mat4 uFromTheCabin;
uniform vec3 uTablet;
vec3 tabletOn(vec3 place) {
  vec3 facing = normalize(cross(dFdx(place), dFdy(place)));
  vec3 at = (uFromTheCabin * vec4(place, 1.0)).xyz;
  vec3 turned = normalize(mat3(uFromTheCabin) * facing);
  return uTablet * lightFrom(vec2(${TABLET.wide / 2}, ${TABLET.tall / 2}), at, turned);
}
`;
