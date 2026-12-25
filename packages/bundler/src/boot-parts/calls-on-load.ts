const DEFERRED = /Function|^MethodDefinition$/;
const CALL = /^(Call|New)Expression$/;

type Node = { type: string };

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';

/** How many calls a module makes as it loads: those written outside any function. */
export function callsOnLoad(program: object): number {
  let calls = 0;
  const waiting: object[] = [program];
  for (let node = waiting.pop(); node; node = waiting.pop()) {
    for (const child of Object.values(node).flat()) {
      if (isNode(child) && !DEFERRED.test(child.type)) {
        calls += CALL.test(child.type) ? 1 : 0;
        waiting.push(child);
      }
    }
  }
  return calls;
}
