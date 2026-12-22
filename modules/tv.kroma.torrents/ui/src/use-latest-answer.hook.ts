import { useCallback, useRef } from 'react';

/** Keeps the answer to the last question alone. What `latest` returns settles
 *  as the promise it was given does, and never settles once `latest` was called
 *  again or `forget` was: nothing chained on it runs for an old question. */
export function useLatestAnswer() {
  const question = useRef(0);

  const forget = useCallback(() => {
    question.current += 1;
  }, []);

  const latest = useCallback(
    <T>(answer: Promise<T>) => {
      forget();
      const asked = question.current;
      const whileLast =
        <V>(settle: (value: V) => void) =>
        (value: V) => {
          if (question.current === asked) {
            settle(value);
          }
        };
      return new Promise<T>((resolve, reject) => {
        answer.then(whileLast(resolve), whileLast(reject));
      });
    },
    [forget],
  );

  return { latest, forget };
}
