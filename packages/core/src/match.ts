// A tiny, typed pattern-matcher replacing `if/else-if` and ternary ladders with
// a flat chain.

type Predicate<T> = (value: T) => boolean;
type Produce<T, R> = R | ((value: T) => R);

interface Matcher<T, R> {
  /** `cond` is a predicate, or a value compared with `===`. */
  when<U>(cond: Predicate<T> | T, produce: Produce<T, U>): Matcher<T, R | U>;
  otherwise<U>(fallback: Produce<T, U>): R | U;
}

function evaluate<T, R>(produce: Produce<T, R>, value: T): R {
  return typeof produce === 'function' ? (produce as (value: T) => R)(value) : produce;
}

function hits<T>(cond: Predicate<T> | T, value: T): boolean {
  return typeof cond === 'function' ? (cond as Predicate<T>)(value) : value === cond;
}

function settled<T, R>(result: R): Matcher<T, R> {
  const matcher: Matcher<T, R> = { when: () => matcher, otherwise: () => result };
  return matcher;
}

function pending<T, R>(value: T): Matcher<T, R> {
  const matcher: Matcher<T, R> = {
    when: (cond, produce) => (hits(cond, value) ? settled(evaluate(produce, value)) : matcher),
    otherwise: (fallback) => evaluate(fallback, value),
  };
  return matcher;
}

/** First match wins, and only the winning branch's producer is evaluated. */
export function match<T>(value: T): Matcher<T, never> {
  return pending(value);
}
