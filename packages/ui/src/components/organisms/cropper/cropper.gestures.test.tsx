import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { sizedBy } from '#ui/testing-sizes';
import { mouse } from '#ui/mouse.fixture';
import { Cropper, type CropperRootProps } from './index';
import { cropperProbe, settle } from './cropper.fixture';

vi.mock('#ui/lib/image/image-size', () => ({
  imageSize: () => Promise.resolve({ width: 400, height: 200 }),
}));

const FRAME = 200;
const PHOTO = 'https://kroma.test/photo.jpg';

beforeAll(() => sizedBy(() => ({ width: FRAME, height: FRAME })));

const { Probe, cropper } = cropperProbe();

async function show(props: Partial<CropperRootProps> = {}) {
  render(
    onScreen(
      <Cropper.Root src={PHOTO} {...props}>
        <Cropper.Frame />
        <Probe />
      </Cropper.Root>,
    ),
  );
  await settle();
}

const frame = () => screen.getByLabelText('Crop');
const picture = () => frame().querySelector('img')?.parentElement?.parentElement as HTMLElement;
const surface = () => picture().parentElement as HTMLElement;

function drag(dx: number, dy: number) {
  mouse('mousedown', surface(), { clientX: 100, clientY: 100, button: 0, stamp: 1000 });
  mouse('mousemove', document.body, {
    clientX: 100 + dx,
    clientY: 100 + dy,
    buttons: 1,
    stamp: 1010,
  });
  mouse('mouseup', document.body, { clientX: 100 + dx, clientY: 100 + dy, stamp: 1020 });
}

type Point = readonly [number, number];

function touch(kind: string, points: readonly Point[], stamp: number, changedFrom = 0) {
  const node = surface();
  const touches = points.map(([pageX, pageY], identifier) => ({
    identifier,
    pageX,
    pageY,
    clientX: pageX,
    clientY: pageY,
    target: node,
  }));
  const event = new Event(kind, { bubbles: true, cancelable: true });
  Object.assign(event, {
    touches,
    targetTouches: touches,
    changedTouches: touches.slice(changedFrom),
  });
  Object.defineProperty(event, 'timeStamp', { value: stamp });
  fireEvent(node, event);
}

/** Whether the page got the turn too. */
function wheel(deltaY: number): boolean {
  let isLeft = true;
  act(() => {
    isLeft = surface().dispatchEvent(
      new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }),
    );
  });
  return isLeft;
}

describe('the Cropper frame under a pointer', () => {
  it('pans with a drag, by the share of the frame it crossed', async () => {
    await show();

    drag(50, 30);

    expect(cropper().transform.x).toBeCloseTo(0.25);
    expect(cropper().transform.y).toBe(0);
  });

  it('stays put under a drag before the frame has been measured', async () => {
    render(
      onScreen(
        <Cropper.Root src={PHOTO}>
          <Cropper.Frame />
          <Probe />
        </Cropper.Root>,
      ),
    );

    drag(50, 30);

    expect(cropper().transform.x).toBe(0);
    await settle();
  });

  it('zooms with a pinch, by how far the two fingers spread', async () => {
    await show();

    touch(
      'touchstart',
      [
        [80, 100],
        [120, 100],
      ],
      1000,
    );
    touch(
      'touchmove',
      [
        [60, 100],
        [140, 100],
      ],
      1010,
    );

    expect(cropper().transform.zoom).toBeCloseTo(2);
  });

  it('carries on from where it is when a second finger joins a drag', async () => {
    await show();

    touch('touchstart', [[100, 100]], 1000);
    touch('touchmove', [[120, 100]], 1010);
    expect(cropper().transform.x).toBeCloseTo(0.1);
    touch(
      'touchstart',
      [
        [120, 100],
        [160, 100],
      ],
      1020,
      1,
    );
    touch(
      'touchmove',
      [
        [120, 100],
        [160, 100],
      ],
      1030,
    );
    touch(
      'touchmove',
      [
        [110, 100],
        [170, 100],
      ],
      1040,
    );

    expect(cropper().transform.zoom).toBeCloseTo(1.5);
    expect(cropper().transform.x).toBeCloseTo(0.15);
  });

  it('never presses the frame with the click a drag ends in', async () => {
    await show();

    fireEvent.click(surface());

    expect(frame().getAttribute('aria-pressed')).toBe('false');
  });

  it('zooms on the wheel, in on the way up', async () => {
    await show();

    wheel(-500);
    expect(cropper().transform.zoom).toBeCloseTo(1.5);
    wheel(200);
    expect(cropper().transform.zoom).toBeCloseTo(1.3);
  });

  it('keeps the page still under the wheel', async () => {
    await show();

    expect(wheel(-500)).toBe(false);
  });

  it('dims everything outside the circle', async () => {
    await show({ shape: 'circle' });

    const dim = surface().querySelector('svg');

    expect(dim?.querySelector('path')?.getAttribute('fill-rule')).toBe('evenodd');
    expect(dim?.querySelector('path')?.getAttribute('d')).toContain(`a${FRAME / 2} ${FRAME / 2}`);
    expect(dim?.querySelector('circle')?.getAttribute('r')).toBe(String(FRAME / 2 - 0.5));
  });

  it('dims nothing around a rectangle', async () => {
    await show({ shape: 'rect' });

    expect(surface().querySelector('svg')).toBeNull();
  });
});
