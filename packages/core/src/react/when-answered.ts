/** Hands `take` what `asked` resolves to, and `refused` why it did not. An
 *  effect returns what this returns: called first, neither hears of it. */
export function whenAnswered<Answer>(
  asked: Promise<Answer>,
  take: (answer: Answer) => void,
  refused: (reason: unknown) => void = () => undefined,
): () => void {
  let awaited = true;
  asked
    .then((answer) => awaited && take(answer))
    .catch((error: unknown) => awaited && refused(error));
  return () => {
    awaited = false;
  };
}
