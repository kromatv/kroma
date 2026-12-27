import { Camera, Scene, WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MirrorFloor } from './mirror-floor';
import { rendererByHand } from './renderer.fixture';
import { whenCompiled } from './when-compiled';

class Program {
  isCompiled = false;
}

let next: FrameRequestCallback | undefined;

const nextFrame = () => next?.(0);

function graphics(extension: object | null, programs: { program: unknown }[] | null) {
  const { renderer, asked } = rendererByHand({ wide: 1, tall: 1 });
  const seen = Object.assign(renderer, {
    compile: vi.fn(),
    info: { programs },
    getContext: () => ({
      getExtension: () => extension,
      getProgramParameter: ({ isCompiled }: Program) => isCompiled,
    }),
  });
  return { seen, asked };
}

function wait(by: ReturnType<typeof graphics>, scene = new Scene()) {
  const onDone = vi.fn();
  const stop = by.asked((gl) => whenCompiled({ gl, scene, camera: new Camera() }, onDone));
  return { onDone, stop };
}

beforeEach(() => {
  vi.stubGlobal('WebGLProgram', Program);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
    next = frame;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = undefined;
  });
});

describe('whenCompiled', () => {
  it('waits for every program, without holding the page', () => {
    const [ready, late] = [new Program(), new Program()];
    ready.isCompiled = true;
    const { onDone } = wait(graphics({}, [{ program: ready }, { program: late }]));

    nextFrame();
    expect(onDone).not.toHaveBeenCalled();
    late.isCompiled = true;
    nextFrame();

    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('does not wait where the browser cannot tell, or for what is no program', () => {
    const blind = wait(graphics(null, [{ program: new Program() }]));
    nextFrame();
    const other = wait(graphics({}, [{ program: undefined }]));
    nextFrame();
    const none = wait(graphics({}, null));
    nextFrame();

    expect(blind.onDone).toHaveBeenCalledTimes(1);
    expect(other.onDone).toHaveBeenCalledTimes(1);
    expect(none.onDone).toHaveBeenCalledTimes(1);
  });

  it('compiles once more for the reflection of a floor', () => {
    const plain = graphics(null, []);
    const mirrored = graphics(null, []);

    wait(plain);
    wait(mirrored, new Scene().add(new MirrorFloor({ wide: 8, deep: 6 })));

    expect(plain.seen.compile).toHaveBeenCalledTimes(1);
    expect(mirrored.seen.compile).toHaveBeenCalledTimes(2);
    expect(mirrored.seen.setRenderTarget.mock.calls).toEqual([
      [expect.any(WebGLRenderTarget)],
      [null],
    ]);
  });

  it('stops waiting', () => {
    const { onDone, stop } = wait(graphics(null, []));

    stop();
    nextFrame();

    expect(onDone).not.toHaveBeenCalled();
  });
});
