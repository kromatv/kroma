import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Frost } from '#ui/components/atoms/frost';
import { IconButton } from '#ui/components/atoms/icon-button';
import { CONTROL_SIZE, type Px } from '#ui/components/organisms/player/lib/metrics';
import { VolumeGlyph } from '#ui/components/organisms/player/parts/volume-glyph.component';
import { sv, useSv } from '#ui/core';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { VolumeRail } from './volume-rail.component';

// The volume pill's wrapper isn't a kit atom (it holds a button AND a slider),
// so its focus visuals live on the wrapper itself.
const volumePill = sv({
  base: {
    bg: 'tint/12',
    border: 'tint/20',
    _hover: { bg: 'tint/18' },
    _press: { bg: 'tint/22' },
    _focus: { bg: 'tint/22', ring: 'focusLift', z: 1 },
  },
});

const NUDGES: Partial<Record<string, -1 | 1>> = { up: 1, down: -1 };

export interface VolumeControlProps {
  muted: boolean;
  volume: number;
  max: number;
  px: Px;
  onFocus: () => void;
  onBlur: () => void;
  onToggle: () => void;
  onVolume: (volume: number) => void;
  onNudge: (dir: -1 | 1) => void;
  label: string;
  muteLabel: string;
}

/** The volume pill: a mute key and a drag rail in one control. */
export function VolumeControl(props: Readonly<VolumeControlProps>) {
  const { onFocus, onBlur, onToggle, onNudge, label } = props;
  return (
    <Focusable
      ring={false}
      label={label}
      onPress={onToggle}
      onFocus={onFocus}
      onBlur={onBlur}
      onKey={(direction) => {
        const step = NUDGES[direction];
        if (step) {
          onNudge(step);
        }
        return step != null;
      }}
    >
      {({ focused }) => <Pill {...props} focused={focused} />}
    </Focusable>
  );
}

function Pill(props: Readonly<VolumeControlProps & { focused: boolean }>) {
  const { muted, volume, max, px, focused, onToggle, onVolume, label, muteLabel } = props;
  const pill = useSv(volumePill)(undefined, { focus: focused }).root;
  const size = px(CONTROL_SIZE.volume);
  const level = muted ? 0 : volume;
  return (
    <Frost>
      <Box row align="center" shrink={0} h={size} radius="pill" overflow="hidden" style={pill}>
        {/* Controlled at `false`: the PILL carries the focus visuals for the whole
          control, but the button must still opt out of platform focus. */}
        <IconButton
          variant="ghost"
          diameter={size}
          focused={false}
          style={NO_OUTLINE}
          label={muteLabel}
          onPress={onToggle}
        >
          <VolumeGlyph level={level} size={px(24)} />
        </IconButton>
        <VolumeRail level={level} max={max} px={px} label={label} onVolume={onVolume} />
      </Box>
    </Frost>
  );
}
