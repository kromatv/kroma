import { Box, Focusable, gradient, Section, SegmentGroup, styles } from '@kromatv/ui/kit';
import { GROUNDS, type NamedGround } from '../../design/grounds';
import type { Ground } from '../../design/icon-design';
import { inkOn } from '../../design/ink-on';
import { groundAs } from '../lib/ground-kind';
import { groundCss } from '../lib/picture';
import { useIcon } from '../state/studio-context';
import { Amount } from './amount.component';
import { InkPicker } from './ink-picker.component';
import { StopsEditor } from './stops-editor.component';

const KINDS: readonly { kind: Ground['kind']; label: string }[] = [
  { kind: 'linear', label: 'Linear' },
  { kind: 'radial', label: 'Radial' },
  { kind: 'plain', label: 'Plain' },
];

function Named({ id, ground }: Readonly<NamedGround>) {
  const { design, change } = useIcon();
  const chosen = JSON.stringify(design.ground) === JSON.stringify(ground);
  return (
    <Focusable
      label={id}
      pressed={chosen}
      onPress={() => {
        const follows = design.ink === inkOn(design.ground);
        change({ ground, ink: follows ? inkOn(ground) : design.ink });
      }}
      style={[s.named, chosen ? s.chosen : null]}
    >
      <Box style={[s.swatch, gradient(groundCss(ground))]} />
    </Focusable>
  );
}

function Radial({ ground }: Readonly<{ ground: Extract<Ground, { kind: 'radial' }> }>) {
  const { change } = useIcon();
  const parts = [
    { part: 'x', label: 'Centre, across', max: 100 },
    { part: 'y', label: 'Centre, down', max: 100 },
    { part: 'reach', label: 'Reach', max: 150 },
  ] as const;
  return parts.map(({ part, label, max }) => (
    <Amount
      key={part}
      label={label}
      value={Math.round(ground[part] * 100)}
      min={part === 'reach' ? 5 : 0}
      max={max}
      unit=" %"
      onChange={(percent) => change({ ground: { ...ground, [part]: percent / 100 } }, part)}
    />
  ));
}

function Colours({ ground }: Readonly<{ ground: Ground }>) {
  const { change } = useIcon();
  if (ground.kind === 'plain') {
    return (
      <InkPicker
        label="Background"
        ink={ground.ink}
        onChange={(ink) => change({ ground: { ...ground, ink } }, 'ground ink')}
      />
    );
  }
  return (
    <>
      <StopsEditor ground={ground} />
      {ground.kind === 'linear' ? (
        <Amount
          label="Angle"
          value={ground.angle}
          min={0}
          max={360}
          unit="°"
          onChange={(angle) => change({ ground: { ...ground, angle } }, 'angle')}
        />
      ) : (
        <Radial ground={ground} />
      )}
    </>
  );
}

/** What is behind the glyph. */
export function GroundPanel() {
  const { design, change } = useIcon();
  const { ground } = design;
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>Background</Section.Title>
      </Section.Header>
      <Box row wrap gap={2}>
        {GROUNDS.map((named) => (
          <Named key={named.id} {...named} />
        ))}
      </Box>
      <SegmentGroup.Root
        label="Kind of background"
        size="sm"
        stretch
        value={ground.kind}
        onValueChange={(kind) => change({ ground: groundAs(kind, ground) })}
      >
        {KINDS.map(({ kind, label }) => (
          <SegmentGroup.Item key={kind} value={kind}>
            <SegmentGroup.Label>{label}</SegmentGroup.Label>
          </SegmentGroup.Item>
        ))}
      </SegmentGroup.Root>
      <Colours ground={ground} />
    </Section.Root>
  );
}

const s = styles({
  named: {
    w: 36,
    h: 36,
    p: 2,
    radius: 'md',
    borderWidth: 2,
    borderColor: 'transparent',
    ':hover': { borderColor: 'tint/24' },
  },
  chosen: { borderColor: 'accent', ':focus': { borderColor: 'transparent' } },
  swatch: { flex: true, radius: 'sm' },
});
