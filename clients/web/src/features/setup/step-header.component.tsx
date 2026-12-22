import { GuidedFlow } from '@kromatv/ui/kit';

/** The question a step asks, and the sentence under it. */
export function StepHeader({ title, subtitle }: Readonly<{ title: string; subtitle: string }>) {
  return (
    <GuidedFlow.Header>
      <GuidedFlow.Title>{title}</GuidedFlow.Title>
      <GuidedFlow.Subtitle>{subtitle}</GuidedFlow.Subtitle>
    </GuidedFlow.Header>
  );
}
