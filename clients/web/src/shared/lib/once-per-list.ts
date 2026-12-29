/** `work`, done once for each list it is given: its answer is kept for as long as
 * the list is. The list never changes, as nothing the queries hold does. */
export function oncePerList<L extends object, R extends object>(work: (list: L) => R) {
  const answers = new WeakMap<L, R>();
  return (list: L): R => {
    const held = answers.get(list);
    if (held) {
      return held;
    }
    const answer = work(list);
    answers.set(list, answer);
    return answer;
  };
}
