// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lateAnswers } from './late-answers.fixture';
import { useLatestAnswer } from './use-latest-answer.hook';

function listener() {
  const late = lateAnswers<string>();
  const heard: string[] = [];
  const { result } = renderHook(() => useLatestAnswer());
  const ask = () => {
    void result.current
      .latest(late.ask())
      .then((answer) => heard.push(answer))
      .catch((error: unknown) => heard.push(String(error)))
      .finally(() => heard.push('done'));
  };
  return { late, heard, ask, forget: () => result.current.forget() };
}

describe('the latest answer', () => {
  it('settles as the only question asked does', async () => {
    const { late, heard, ask } = listener();
    ask();

    await late.land(0, 'yes');

    expect(heard).toEqual(['yes', 'done']);
  });

  it('fails as the only question asked does', async () => {
    const { late, heard, ask } = listener();
    ask();

    await late.fail(0, new Error('down'));

    expect(heard).toEqual(['Error: down', 'done']);
  });

  it('is never the one to an older question, whether it lands or fails', async () => {
    const { late, heard, ask } = listener();
    ask();
    ask();
    ask();
    await late.land(2, 'last');

    await late.land(0, 'first');
    await late.fail(1, new Error('second'));

    expect(heard).toEqual(['last', 'done']);
  });

  it('is dropped once its question was forgotten', async () => {
    const { late, heard, ask, forget } = listener();
    ask();
    forget();

    await late.land(0, 'yes');

    expect(heard).toEqual([]);
  });
});
