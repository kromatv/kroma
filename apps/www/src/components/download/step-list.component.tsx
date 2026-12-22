import { Rich } from '#site/components/rich.component';

export interface StepListProps {
  steps: readonly string[];
}

export function StepList({ steps }: Readonly<StepListProps>) {
  return (
    <ol className="list-decimal space-y-2.5 ps-5 marker:text-dim">
      {steps.map((step, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- authored inline, never reordered
        <li key={i} className="ps-1 leading-relaxed text-muted">
          <Rich>{step}</Rich>
        </li>
      ))}
    </ol>
  );
}
