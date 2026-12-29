import { Box, ListRow, styles, Switch } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { Move } from '#admin/shared/arrange/arrange';
import { MoveButtons } from '#admin/shared/sign-in/sign-in-methods.component';

const s = styles({
  words: { grow: 1, shrink: 1, minW: 0, gap: 2 },
  hidden: { opacity: 0.5 },
});

/** Where a line stands in its list. */
export interface LinePlace {
  index: number;
  count: number;
}

interface ArrangedLineProps {
  name: string;
  hint?: string;
  leading?: ReactNode;
  place: LinePlace;
  shown: boolean;
  /** What the switch says to a screen reader. */
  showLabel: string;
  busy: boolean;
  onMove: (move: Move) => void;
  onShow: (shown: boolean) => void;
}

function Controls(props: Readonly<Omit<ArrangedLineProps, 'hint' | 'leading'>>) {
  const { name, place, shown, showLabel, busy, onMove, onShow } = props;
  return (
    <>
      <MoveButtons
        name={name}
        first={busy || place.index === 0}
        last={busy || place.index === place.count - 1}
        onMove={(by) => onMove({ from: place.index, by })}
      />
      <Switch checked={shown} disabled={busy} label={showLabel} onCheckedChange={onShow} />
    </>
  );
}

/** One line of a list the admin arranges: its name, what moves it one place up
 *  or down, and a switch that hides it, faded while it is hidden. */
export function ArrangedLine({ hint, leading, ...line }: Readonly<ArrangedLineProps>) {
  return (
    <ListRow.Line>
      {leading ? <ListRow.Leading>{leading}</ListRow.Leading> : null}
      <Box style={[s.words, line.shown ? null : s.hidden]}>
        <ListRow.Label lines={hint ? 2 : 1}>{line.name}</ListRow.Label>
        {hint ? <ListRow.Hint lines={2}>{hint}</ListRow.Hint> : null}
      </Box>
      <ListRow.Trailing>
        <Controls {...line} />
      </ListRow.Trailing>
    </ListRow.Line>
  );
}
