import type { ReactNode } from 'react';
import type { Object3D } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { ScreenLight } from '#site/lib/devices/screen-light';
import { TelevisionPicture } from '#site/lib/devices/television';
import type { StageId } from '#site/lib/download-stage/plan';
import { LiveStage } from './live-stage.component';

vi.mock('#site/components/scene/stage-canvas.component', () => ({
  StageCanvas: ({ children }: { children: ReactNode }) => children,
}));

function stageOf(stage: StageId) {
  const begin = vi.fn(() => () => undefined);
  const onArrive = vi.fn();
  const film = document.createElement('video');
  const scene = (next: StageId) => (
    <LiveStage stage={next} onArrive={onArrive} film={film} on={0} begin={begin} />
  );
  return { begin, onArrive, scene, performance: perform(scene(stage)) };
}

function modelsIn(scene: Object3D): string[] {
  const names: string[] = [];
  scene.traverse(({ name }) => {
    const model = /\/([\w-]+)\.glb/.exec(name)?.[1];
    if (model) {
      names.push(model);
    }
  });
  return names;
}

function lampsIn(scene: Object3D): number {
  let count = 0;
  scene.traverse((thing) => {
    count += thing instanceof ScreenLight ? 1 : 0;
  });
  return count;
}

beforeEach(() => propsByHand());

describe('LiveStage', () => {
  it.each<[StageId, number, number]>([
    ['television', 1, 0],
    ['phone', 0, 1],
    ['slates', 0, 2],
    ['laptop', 0, 1],
  ])('plays the films on the screens of the %s stage', async (stage, televisions, screens) => {
    const { begin, performance } = stageOf(stage);
    const { state } = await performance;

    expect(materials(state.scene, TelevisionPicture)).toHaveLength(televisions);
    expect(materials(state.scene, ScreenPicture)).toHaveLength(screens);
    await vi.waitFor(() => expect(begin).toHaveBeenCalledTimes(1));
  });

  it.each<[StageId, number]>([
    ['handheld', 1],
    ['disks', 0],
    ['server', 0],
  ])('plays none on the %s stage', async (stage, screens) => {
    const { begin, performance } = stageOf(stage);
    const { state } = await performance;

    expect(materials(state.scene, ScreenPicture)).toHaveLength(screens);
    expect(modelsIn(state.scene)).not.toEqual([]);
    expect(begin).not.toHaveBeenCalled();
  });

  it('lights the keys of a laptop with its screen, and nothing on a phone', async () => {
    const laptop = await stageOf('laptop').performance;
    const phone = await stageOf('phone').performance;

    expect(lampsIn(laptop.state.scene)).toBe(1);
    expect(lampsIn(phone.state.scene)).toBe(0);
  });

  it('says what stands there, each time it changes, and when nothing does', async () => {
    const { onArrive, performance, scene } = stageOf('disks');
    const { show, leave } = await performance;
    expect(onArrive).toHaveBeenLastCalledWith('disks');

    await show(scene('handheld'));
    await vi.waitFor(() => expect(onArrive).toHaveBeenLastCalledWith('handheld'));

    await leave();
    await vi.waitFor(() => expect(onArrive).toHaveBeenLastCalledWith(null));
  });
});
