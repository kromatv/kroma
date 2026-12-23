import { type Camera, type Scene, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { MirrorFloor } from '#site/lib/scene/mirror-floor';

/** `COMPLETION_STATUS_KHR`, of the extension that compiles beside the page. */
const COMPLETED = 0x91b1;

const OFF_THE_SCREEN = new WebGLRenderTarget(1, 1);

interface Drawn {
  gl: WebGLRenderer;
  scene: Scene;
  camera: Camera;
}

function isDone(renderer: WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const beside = gl.getExtension('KHR_parallel_shader_compile');
  return (
    !beside ||
    (renderer.info.programs ?? []).every(
      ({ program }) =>
        !(program instanceof WebGLProgram) || gl.getProgramParameter(program, COMPLETED),
    )
  );
}

/** What stands on a mirror is drawn once more, and that takes programs of its own. */
function compile({ gl, scene, camera }: Drawn): void {
  gl.compile(scene, camera);
  if (scene.children.some((part) => part instanceof MirrorFloor)) {
    gl.setRenderTarget(OFF_THE_SCREEN);
    gl.compile(scene, camera);
    gl.setRenderTarget(null);
  }
}

/** Has the graphics card compile a scene beside the page, which goes on meanwhile, and calls back
 *  when it can be drawn at once. What it gives back stops the waiting. */
export function whenCompiled(drawn: Drawn, onDone: () => void): () => void {
  let frame = 0;
  const look = () => {
    if (isDone(drawn.gl)) {
      onDone();
    } else {
      frame = requestAnimationFrame(look);
    }
  };
  compile(drawn);
  frame = requestAnimationFrame(look);
  return () => cancelAnimationFrame(frame);
}
