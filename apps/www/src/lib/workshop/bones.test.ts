import { Group, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { showBones } from './bones';

function boneTo(...tip: number[]): Group {
  const bone = new Group();
  bone.userData.tip = tip;
  return bone;
}

/** The end of what is drawn on this bone, in the space of the bone. */
function endOf(bone: Object3D): number[] {
  const drawn = bone.children[0]?.children[0];
  const end = drawn?.localToWorld(new Vector3(0, 1, 0)) ?? new Vector3();
  return bone
    .worldToLocal(end)
    .toArray()
    .map((metres) => Number(metres.toFixed(6)));
}

describe('showBones', () => {
  it.each([
    ['up', [0, 0.26, 0]],
    ['down', [0, -0.05, 0]],
    ['to the side', [0.052, -0.04, 0.01]],
  ])('draws a bone that goes %s from its joint to its end', (_, tip) => {
    const bone = boneTo(...tip);
    const kromie = new Group().add(bone);

    showBones(kromie);
    kromie.updateMatrixWorld(true);

    expect(endOf(bone)).toEqual(tip);
  });

  it('draws it over the body, with the joint in front', () => {
    const bone = boneTo(0, 1, 0);

    showBones(new Group().add(bone));

    const orders = bone.children[0]?.children.map(({ renderOrder }) => renderOrder) ?? [];
    expect(orders[0]).toBeGreaterThan(0);
    expect(orders[1]).toBeGreaterThan(orders[0] ?? 0);
  });

  it('draws nothing on a part that is no bone, and takes away what it drew', () => {
    const [bone, other] = [boneTo(0, 1, 0), new Group()];

    const hide = showBones(new Group().add(bone, other));
    expect([bone.children.length, other.children.length]).toEqual([1, 0]);

    hide();
    expect(bone.children).toEqual([]);
  });
});
