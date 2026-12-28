import { Box, Button, Field, gradient, IconButton, Slider, styles } from '@kromatv/ui/kit';
import { inOrder } from '../../design/ground';
import { type Ground, MAX_STOPS, type Stop } from '../../design/icon-design';
import { withOneMore } from '../lib/ground-kind';
import { rampOf } from '../lib/picture';
import { useIcon } from '../state/studio-context';
import { InkPicker } from './ink-picker.component';

type Ramp = Exclude<Ground, { kind: 'plain' }>;

const FEWEST = 2;

interface StopsProps {
  stops: readonly Stop[];
  onChange: (stops: Stop[], gesture?: string) => void;
}

function Places({ stops, onChange }: Readonly<StopsProps>) {
  const { settle } = useIcon();
  return (
    <Slider
      label="Where each colour stands"
      size="sm"
      value={stops.map(({ at }) => Math.round(at * 100))}
      onValueChange={(places) =>
        onChange(
          stops.map((stop, place) => ({ ...stop, at: (places[place] ?? 0) / 100 })),
          'stops',
        )
      }
      onValueCommit={settle}
    />
  );
}

function Colour({ stops, onChange, place }: Readonly<StopsProps & { place: number }>) {
  const stop = stops[place];
  return stop ? (
    <InkPicker
      label={`Colour ${place + 1}`}
      ink={stop.ink}
      onChange={(ink) => onChange(stops.with(place, { ...stop, ink }), `colour ${place}`)}
    >
      {stops.length > FEWEST ? (
        <Button
          variant="ghost"
          size="sm"
          icon="trash"
          label="Remove this colour"
          onPress={() => onChange(stops.toSpliced(place, 1))}
        />
      ) : null}
    </InkPicker>
  ) : null;
}

/** The colours of a ground and where each one stands along it. */
export function StopsEditor({ ground }: Readonly<{ ground: Ramp }>) {
  const { change } = useIcon();
  const stops = inOrder(ground.stops);
  const put = (next: Stop[], gesture?: string) =>
    change({ ground: { ...ground, stops: next } }, gesture);
  return (
    <Field.Root label="Colours">
      <Box style={[s.ramp, gradient(rampOf(ground))]} />
      <Places stops={stops} onChange={put} />
      <Box row wrap gap={8} align="center">
        {Array.from(stops.keys(), (place) => (
          <Colour key={place} place={place} stops={stops} onChange={put} />
        ))}
        {stops.length < MAX_STOPS ? (
          <IconButton
            icon="plus"
            control="sm"
            label="Add a colour"
            onPress={() => put(withOneMore(stops))}
          />
        ) : null}
      </Box>
    </Field.Root>
  );
}

const s = styles({
  ramp: { h: 14, radius: 'pill' },
});
