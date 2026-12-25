// What a React interaction costs: `const run = record()`, render, press, then `run.stop()` gives
// `churn` (destroyed and rebuilt), `rerenders` and `elements`. Name the package as a setup file,
// or use `measure` from `@kromatv/react-audit/react`.

export type { Commit, Work } from './analyse';
export { churn, components, hosts, rerenders } from './analyse';
export type { Fiber, Root } from './fiber';
export { installHook, isConnected, onCommit, onUnmount } from './hook';
export type { Result } from './record';
export { record, resultOf } from './record';
export { formatResult } from './report';
