import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHART_FRAMES, createPerfSampler } from './perf';

const {
  markFocus,
  markGridFocus,
  markPress,
  perfReport,
  perfRunning,
  resetPerf,
  startPerf,
  stopPerf,
} = createPerfSampler();

function frameClock() {
  let cb: ((now: number) => void) | null = null;
  vi.stubGlobal('requestAnimationFrame', (fn: (now: number) => void) => {
    cb = fn;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  return {
    paint(...at: number[]) {
      for (const t of at) {
        const next = cb;
        cb = null;
        next?.(t);
      }
    },
  };
}

function clock(start = 1_000) {
  let t = start;
  vi.stubGlobal('performance', { now: () => t });
  return { advance: (ms: number) => (t += ms) };
}

beforeEach(() => {
  resetPerf();
  stopPerf();
});

afterEach(() => {
  stopPerf();
  resetPerf();
  vi.unstubAllGlobals();
});

describe('start / stop', () => {
  it('starts, reports running, and stops', () => {
    frameClock();
    expect(perfRunning()).toBe(false);
    startPerf();
    expect(perfRunning()).toBe(true);
    stopPerf();
    expect(perfRunning()).toBe(false);
  });

  it('is idempotent: starting twice asks for one frame loop', () => {
    const raf = vi.fn(() => 1);
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    startPerf();
    startPerf();
    expect(raf).toHaveBeenCalledTimes(1);
  });

  it('records nothing once stopped', () => {
    const frames = frameClock();
    startPerf();
    frames.paint(100, 116);
    stopPerf();
    const before = perfReport().frameCount;
    frames.paint(132, 148);
    expect(perfReport().frameCount).toBe(before);
  });
});

describe('perfReport', () => {
  it('reads as empty before anything is measured', () => {
    expect(perfReport()).toMatchObject({ fps: 0, worstFrame: 0, frameCount: 0, responseCount: 0 });
  });

  // Three paints make two gaps.
  it('measures the gaps between frames, not the frames', () => {
    const frames = frameClock();
    startPerf();
    frames.paint(100, 116, 132);
    expect(perfReport().frameCount).toBe(2);
  });

  it('reports the worst frame, which an average would hide', () => {
    const frames = frameClock();
    startPerf();
    const times = [100];
    for (let i = 1; i <= 19; i++) {
      times.push(100 + i * 16);
    }
    times.push(100 + 19 * 16 + 200);
    frames.paint(...times);
    const report = perfReport();
    expect(report.worstFrame).toBe(200);
    expect(report.jankyFrames).toBe(1);
  });

  it('counts a frame as janky only past two 60Hz budgets', () => {
    const frames = frameClock();
    startPerf();
    // 33ms is the threshold itself, so it is not jank; 34 is.
    frames.paint(100, 133, 167);
    expect(perfReport().jankyFrames).toBe(1);
  });

  it('hands out only the chart window, ending on the newest frame', () => {
    const frames = frameClock();
    startPerf();
    const times = Array.from({ length: 120 }, (_, i) => 100 + i * 16);
    frames.paint(...times, 100 + 119 * 16 + 200);
    const report = perfReport();
    expect(report.frameCount).toBe(120);
    expect(report.frames).toHaveLength(CHART_FRAMES);
    expect(report.frames.at(-1)).toBe(200);
  });

  it('keeps a bounded window, dropping the oldest frames', () => {
    const frames = frameClock();
    startPerf();
    frames.paint(...Array.from({ length: 300 }, (_, i) => 100 + i * 16));
    expect(perfReport().frameCount).toBe(240);
  });

  it('derives fps from the total elapsed time', () => {
    const frames = frameClock();
    startPerf();
    // Ten gaps of 20ms = 200ms for 10 frames = 50fps.
    frames.paint(...Array.from({ length: 11 }, (_, i) => 100 + i * 20));
    expect(perfReport().fps).toBe(50);
  });
});

describe('press-to-focus', () => {
  it('measures the wait from the remote press to the focus landing', () => {
    frameClock();
    const time = clock();
    startPerf();
    markPress();
    time.advance(120);
    markFocus();
    expect(perfReport()).toMatchObject({ responseCount: 1, responseP50: 120 });
  });

  it('counts only the first focus after each press', () => {
    frameClock();
    const time = clock();
    startPerf();
    markPress();
    time.advance(50);
    markFocus();
    time.advance(50);
    markFocus();
    expect(perfReport().responseCount).toBe(1);
  });

  it('ignores a focus that no press preceded', () => {
    frameClock();
    clock();
    startPerf();
    markFocus();
    expect(perfReport().responseCount).toBe(0);
  });

  it('records nothing at all while stopped', () => {
    frameClock();
    const time = clock();
    markPress();
    time.advance(80);
    markFocus();
    expect(perfReport().responseCount).toBe(0);
  });

  it('reports the median and the worst response', () => {
    frameClock();
    const time = clock();
    startPerf();
    for (const wait of [10, 300, 20]) {
      markPress();
      time.advance(wait);
      markFocus();
    }
    const report = perfReport();
    expect(report.responseWorst).toBe(300);
    expect(report.responseP50).toBe(20);
  });
});

describe('the focused grid cell', () => {
  it('reads as a dash until a grid has moved the focus', () => {
    expect(perfReport().gridCell).toBe('-');
  });

  it('names the row and column once one has', () => {
    markGridFocus(2, 7);
    expect(perfReport().gridCell).toBe('2,7');
  });

  it('is forgotten by a reset, like everything else', () => {
    markGridFocus(1, 1);
    resetPerf();
    expect(perfReport().gridCell).toBe('-');
  });
});

describe('resetPerf', () => {
  it('forgets everything, so a run measures one thing', () => {
    const frames = frameClock();
    startPerf();
    frames.paint(100, 116, 132);
    resetPerf();
    expect(perfReport()).toMatchObject({ frameCount: 0, responseCount: 0 });
  });
});
