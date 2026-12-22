// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { useAttempt } from './use-attempt.hook';

const refused = async () => {
  throw new Error('refused');
};

function attempt() {
  const { result } = renderHook(() => useAttempt());
  return result;
}

async function failed() {
  const result = attempt();
  await act(() => result.current.run(refused, () => 'It did not work'));
  return result;
}

describe('an attempt', () => {
  it('is idle until something runs', () => {
    expect(attempt().current).toMatchObject({ busy: false, error: null });
  });

  it('is busy while the action runs, and idle once it is done', async () => {
    const answer = pendingAnswer<undefined>();
    const onFailed = vi.fn();
    const result = attempt();

    act(() => void result.current.run(() => answer.promise, onFailed));
    expect(result.current).toMatchObject({ busy: true, error: null });

    await act(async () => answer.answer(undefined));
    expect(result.current).toMatchObject({ busy: false, error: null });
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('says what is made of the failure', async () => {
    const result = attempt();

    await act(() => result.current.run(refused, (reason) => `Because: ${String(reason)}`));

    expect(result.current).toMatchObject({ busy: false, error: 'Because: Error: refused' });
  });

  it('says nothing of a failure nothing is made of', async () => {
    const result = attempt();

    await act(() => result.current.run(refused, () => null));

    expect(result.current).toMatchObject({ busy: false, error: null });
  });

  it('drops the last error as soon as it runs again', async () => {
    const result = await failed();

    act(
      () =>
        void result.current.run(
          () => new Promise(() => undefined),
          () => null,
        ),
    );

    expect(result.current).toMatchObject({ busy: true, error: null });
  });

  it('drops the last error when it is cleared', async () => {
    const result = await failed();

    act(() => result.current.clear());

    expect(result.current).toMatchObject({ busy: false, error: null });
  });

  it('stays busy when it is cleared while it runs', () => {
    const result = attempt();
    act(
      () =>
        void result.current.run(
          () => new Promise(() => undefined),
          () => null,
        ),
    );

    act(() => result.current.clear());

    expect(result.current.busy).toBe(true);
  });
});
