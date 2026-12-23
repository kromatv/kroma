// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TvFrameOptions, tvFrame } from './tv-frame';

interface Injected {
  tag: string;
  children: string;
}

function injected(options?: TvFrameOptions): Injected[] {
  const { transformIndexHtml } = tvFrame(options);
  if (typeof transformIndexHtml !== 'function') {
    throw new Error('the frame lost its hook');
  }
  return Reflect.apply(transformIndexHtml, undefined, []);
}

function run(options?: TvFrameOptions): void {
  const script = document.createElement('script');
  script.textContent = injected(options).find(({ tag }) => tag === 'script')?.children ?? '';
  document.head.append(script);
  script.remove();
}

function resizeTo(innerWidth: number, innerHeight: number): void {
  const view = Object.assign(document.defaultView ?? window, { innerWidth, innerHeight });
  view.dispatchEvent(new view.Event('resize'));
}

const framed = () => document.documentElement.dataset.tvFrame;
const hint = () => document.querySelector<HTMLElement>('#kroma-tv-frame-hint');
const press = (key: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

beforeEach(() => {
  vi.useFakeTimers();
  resizeTo(960, 1080);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  delete document.documentElement.dataset.tvFrame;
  localStorage.clear();
});

describe('the frame around a television app in a desktop browser', () => {
  it('scales the stage down to the window', () => {
    run();

    expect(framed()).toBe('on');
    expect(document.documentElement.style.getPropertyValue('--tv-frame-scale')).toBe('0.5');
  });

  it('follows the window as it is resized', () => {
    run();

    resizeTo(480, 1080);

    expect(document.documentElement.style.getPropertyValue('--tv-frame-scale')).toBe('0.25');
  });

  it('says how to leave it, then fades away', () => {
    run({ width: 1280, height: 720 });
    const said = hint()?.textContent;

    vi.advanceTimersByTime(2600);

    expect(said).toBe('1280×720  ·  ` to unframe');
    expect(hint()?.style.opacity).toBe('0');
  });

  it('is left with a backtick, and stays left on the next load', () => {
    run();

    press('`');
    const left = framed();
    document.documentElement.dataset.tvFrame = '';
    run();

    expect(left).toBe('off');
    expect(framed()).toBe('off');
  });

  it('lets a field take the backtick', () => {
    run();
    const field = document.createElement('input');
    document.body.append(field);

    press('`', field);
    press('a');

    expect(framed()).toBe('on');
  });
});

it('sizes its stage to the canvas it is given', () => {
  const [style] = injected({ width: 1280, height: 720 });

  expect(style?.children).toContain('width: 1280px; height: 720px;');
});

it('injects nothing when it is off', () => {
  expect(injected({ enabled: false })).toEqual([]);
});
