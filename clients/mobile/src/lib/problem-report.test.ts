// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  create: vi.fn<(report: unknown) => Promise<unknown>>(),
  router: { canGoBack: () => true, back: vi.fn() },
}));

vi.mock('expo-router', () => ({ useRouter: () => app.router }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ reports: { create: app.create } }),
}));

const { useProblemReport } = await import('./problem-report.hook');

const opened = () => renderHook(() => useProblemReport({ subjectKind: 'show', subjectId: 's1' }));

const written = () => opened().result;

beforeEach(() => {
  vi.useFakeTimers();
  app.create.mockReset().mockResolvedValue({});
  app.router.back.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a report on a title', () => {
  it('goes nowhere before its kind is picked', async () => {
    const report = written();

    await act(() => report.current.send());

    expect(app.create).not.toHaveBeenCalled();
    expect(report.current).toMatchObject({ category: null, message: '', stage: 'writing' });
  });

  it('carries the kind picked and the words without the spaces around them', async () => {
    const report = written();
    act(() => {
      report.current.setCategory('video');
      report.current.setMessage(' Too dark ');
    });

    await act(() => report.current.send());

    expect(app.create).toHaveBeenCalledWith({
      subjectKind: 'show',
      subjectId: 's1',
      category: 'video',
      message: 'Too dark',
    });
  });

  it('carries no words when only spaces were written', async () => {
    const report = written();
    act(() => {
      report.current.setCategory('video');
      report.current.setMessage('  ');
    });

    await act(() => report.current.send());

    expect(app.create).toHaveBeenCalledWith(expect.objectContaining({ message: null }));
  });

  it('is being sent until the server answers', () => {
    app.create.mockReturnValue(new Promise(() => undefined));
    const report = written();
    act(() => report.current.setCategory('video'));

    act(() => {
      void report.current.send();
    });

    expect(report.current.stage).toBe('sending');
  });

  it('goes back a moment after the server took it', async () => {
    const report = written();
    act(() => report.current.setCategory('video'));
    await act(() => report.current.send());

    vi.advanceTimersByTime(1399);
    const early = app.router.back.mock.calls.length;
    vi.advanceTimersByTime(1);

    expect(report.current.stage).toBe('sent');
    expect(early).toBe(0);
    expect(app.router.back).toHaveBeenCalledOnce();
  });

  it('leaves the next page alone when the viewer went back first', async () => {
    const { result, unmount } = opened();
    act(() => result.current.setCategory('video'));
    await act(() => result.current.send());

    unmount();
    vi.advanceTimersByTime(1400);

    expect(app.router.back).not.toHaveBeenCalled();
  });

  it('stays on the page when the server refused it', async () => {
    app.create.mockRejectedValue(new Error('down'));
    const report = written();
    act(() => report.current.setCategory('video'));

    await act(() => report.current.send());
    vi.advanceTimersByTime(1400);

    expect(report.current.stage).toBe('failed');
    expect(app.router.back).not.toHaveBeenCalled();
  });
});
