import { Box, Button, Section } from '@kromatv/ui/kit';
import { strokeOf, withStroke } from '../../design/glyph';
import { useIcon } from '../state/studio-context';
import { Amount } from './amount.component';
import { InkPicker } from './ink-picker.component';
import { Share } from './share.component';

const QUICK = [
  { label: 'White', ink: '#FFFFFF' },
  { label: 'Black', ink: '#18181B' },
];

function Lines() {
  const { design, change } = useIcon();
  const { glyph } = design;
  const width = strokeOf(glyph);
  return glyph.kind === 'letters' || width === null ? null : (
    <Amount
      label="Line width"
      value={width}
      min={0.25}
      max={4}
      step={0.25}
      onChange={(next) => change({ glyph: withStroke(glyph, next) }, 'stroke')}
    />
  );
}

function Colour() {
  const { design, change } = useIcon();
  return (
    <Box row gap={8} align="center">
      <InkPicker label="Icon colour" ink={design.ink} onChange={(ink) => change({ ink }, 'ink')} />
      {QUICK.map(({ label, ink }) => (
        <Button key={ink} size="sm" variant="glass" label={label} onPress={() => change({ ink })} />
      ))}
    </Box>
  );
}

function Centre() {
  const { design, change } = useIcon();
  return (
    <Button
      variant="ghost"
      size="sm"
      label="Centre it"
      disabled={design.x === 0 && design.y === 0}
      onPress={() => change({ x: 0, y: 0 })}
    />
  );
}

/** How the glyph is drawn: its colour, its size, its lines and its tilt. */
export function LookPanel() {
  const { design, change } = useIcon();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>Icon</Section.Title>
        <Section.Actions>
          <Centre />
        </Section.Actions>
      </Section.Header>
      <Colour />
      <Share label="Size" part="size" min={5} max={150} />
      <Lines />
      <Amount
        label="Tilt"
        value={design.turn}
        min={-180}
        max={180}
        unit="°"
        onChange={(turn) => change({ turn }, 'turn')}
      />
    </Section.Root>
  );
}
