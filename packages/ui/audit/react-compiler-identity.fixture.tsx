import type { ComponentType } from 'react';
// Compiled by the same pass as a shipped component.
export function CompiledParent({
  value,
  Child,
}: {
  readonly value: number;
  readonly Child: ComponentType<{ payload: { value: number } }>;
}) {
  return <Child payload={{ value }} />;
}
