/** A request the server has not answered yet, and `land`, which answers it. */
export function pendingAnswer<Value>() {
  const waiting: ((value: Value) => void)[] = [];
  const answer = new Promise<Value>((resolve) => {
    waiting.push(resolve);
  });
  const land = (value: Value) => {
    for (const resolve of waiting) {
      resolve(value);
    }
  };
  return { answer, land };
}
