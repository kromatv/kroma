import { type FrameSampler, hasFrame, SAMPLE_HEIGHT, SAMPLE_WIDTH } from './frame-sampler';

function readCanvas(context: CanvasRenderingContext2D, video: HTMLVideoElement) {
  if (!hasFrame(video)) {
    return null;
  }
  context.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  const { data } = context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  return { width: SAMPLE_WIDTH, height: SAMPLE_HEIGHT, data };
}

/**
 * A sampler for a browser drawing without a GPU, where frames are decoded on the
 * CPU already: scaling one down on a 2D canvas costs a quarter of an upload to a
 * software WebGL. Null without a 2D canvas.
 */
export function openCanvasSampler(): FrameSampler | null {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!context) {
    return null;
  }
  context.imageSmoothingQuality = 'medium';
  return {
    read: (video) => readCanvas(context, video),
    dispose: () => {
      canvas.width = 0;
    },
  };
}
