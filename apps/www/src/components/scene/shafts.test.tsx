// @vitest-environment jsdom
import { ShaderMaterial } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { widthAt } from '#site/lib/scene/shafts';
import { Shafts } from './shafts.component';
import { materials, perform } from './theatre.fixture';

afterEach(() => vi.unstubAllGlobals());

describe('Shafts', () => {
  it('shines six lamps on a ground this far under the stage, and gives their pools back', async () => {
    const { state, leave } = await perform(<Shafts below={0.26} />);
    const lit = materials(state.scene, ShaderMaterial);
    const pools = lit.at(-1);
    const gone = vi.fn();
    pools?.addEventListener('dispose', gone);

    await leave();

    expect(lit).toHaveLength(7);
    expect(pools?.uniforms.uWide?.value).toBe(widthAt(-0.26));
    expect(gone).toHaveBeenCalled();
  });
});
