import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  ShaderMaterial,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';
import { HouseModel } from './house-model';
import { BENCH } from './plan';

const NAMES = ['house', 'away', 'lamps', 'lantern', 'posters', 'tv', 'night'];

function part(name: string): Group {
  const group = new Group();
  group.name = name;
  group.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
  return group;
}

const textures = {
  lamps: new Texture(),
  ways: new Texture(),
  screens: new Texture(),
  posters: new Texture(),
  films: new Texture(),
};

const modelOf = () => new HouseModel(NAMES.map(part), textures, 'tall');

function materialOf(model: HouseModel, name: string): ShaderMaterial {
  const mesh = model.getObjectByName(name)?.children[0];
  if (mesh instanceof Mesh && mesh.material instanceof ShaderMaterial) {
    return mesh.material;
  }
  return expect.unreachable(`${name} has no light of its own`);
}

describe('HouseModel', () => {
  it('puts the bench and its lamp outside', () => {
    const model = modelOf();

    expect(model.getObjectByName('away')?.parent?.position.toArray()).toEqual([...BENCH.tall]);
    expect(model.getObjectByName('house')?.parent).toBe(model);
  });

  it('lights the rooms with the film that is on', () => {
    const model = modelOf();
    const { uFilm } = materialOf(model, 'tv').uniforms;
    expect(uFilm?.value).toBe(0);

    model.step(6.5, 800);

    expect(uFilm?.value).toBe(1);
    expect(materialOf(model, 'house').uniforms.uFilm?.value.getHexString()).toBe('ffc765');
  });

  it('lights those on the sofa with the film that is on', () => {
    const model = modelOf();
    const [lamp] = model.getObjectsByProperty('isPointLight', true);
    const { color } = lamp instanceof PointLight ? lamp : expect.unreachable('it is dark');

    model.step(1, 800);
    expect(color.b).toBeGreaterThan(color.r);
    model.step(5.5, 800);

    expect(color.r).toBeGreaterThan(color.b);
  });

  it('leaves the model that it was made from as it was', () => {
    const house = part('house');

    expect(new HouseModel([house], textures, 'wide').getObjectByName('house')).not.toBe(house);
    expect(house.children[0]).toMatchObject({ material: expect.any(MeshBasicMaterial) });
  });
});
