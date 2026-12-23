// @vitest-environment jsdom
import { Color, ImageLoader, MeshPhysicalMaterial } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform } from '#site/components/scene/theatre.fixture';
import { acrossAt, HANGS, SHAFTS } from '#site/lib/scene/shafts';
import { ModuleTile } from './module-tile.component';

const [CORAL = expect.unreachable('no lamp')] = SHAFTS;
const HIGH = 1.2;

async function tile({ isLit }: { isLit: boolean }) {
  const { state, wait, leave } = await perform(
    <group position={[acrossAt(CORAL, HIGH), HIGH, HANGS.back]}>
      <ModuleTile icon="/lights.svg" isLit={isLit} />
    </group>,
  );
  await wait(1);
  const [material = expect.unreachable('no tile')] = materials(state.scene, MeshPhysicalMaterial);
  return { material, leave };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(ImageLoader.prototype, 'load').mockImplementation((_, onLoad) => {
    const icon = document.createElement('img');
    onLoad?.(icon);
    return icon;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ModuleTile', () => {
  it('takes the colour of the lamp it goes through', async () => {
    const { material } = await tile({ isLit: true });

    expect(material.color.r).toBeGreaterThan(1.5 * material.color.b);
  });

  it('keeps its own where no lamp shines', async () => {
    const { material } = await tile({ isLit: false });

    expect(material.color).toEqual(new Color('#bcbcc2'));
  });

  it('gives its drawing back when it is gone', async () => {
    const { material, leave } = await tile({ isLit: false });
    const gone = vi.fn();
    material.map?.addEventListener('dispose', gone);

    await leave();

    expect(gone).toHaveBeenCalled();
  });
});
