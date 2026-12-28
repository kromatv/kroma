import { Section } from '@kromatv/ui/kit';
import { useIcon } from '../state/studio-context';
import { Amount } from './amount.component';
import { Share } from './share.component';

/** What is laid over and under the glyph. */
export function FinishPanel() {
  const { design, change } = useIcon();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>Finish</Section.Title>
      </Section.Header>
      <Share label="Shadow" part="shadow" />
      <Share label="Light" part="gloss" />
      <Share label="Grain" part="grain" />
      {design.grain > 0 ? (
        <Amount
          label="Grain size"
          value={design.grainSize}
          min={0.2}
          max={3}
          step={0.1}
          onChange={(grainSize) => change({ grainSize }, 'grain size')}
        />
      ) : null}
    </Section.Root>
  );
}
