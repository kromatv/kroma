import { useRef, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useResizableKeys } from '#ui/lib/keys/seam-keys.hook';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { useSeamDrag } from './resizable-drag.hook';
import { SeamFace } from './resizable-seam-face.component';
import { grabBox, type SeamVariant } from './resizable-seam-shape';
import { seam } from './resizable-seam-variants';

const STEP = 24;
const DOUBLE_PRESS_MS = 350;

// react-native-web paints a real cursor; React Native's own `CursorValue` knows
// `auto` and `pointer` and nothing else, so the two resize cursors are stated
// as plain style rather than through the shorthand vocabulary.
const CURSORDefinition = styles({
  horizontal: { cursor: 'col-resize' },
  vertical: { cursor: 'row-resize' },
});

interface SeamProps {
  variant: SeamVariant;
  orientation: GroupOrientation;
  label: string | undefined;
  disabled: boolean;
  share: number;
  onBegin: () => void;
  onDrag: (delta: number, committed: boolean) => void;
  onReset: () => void;
}

function useSeamHold(justDragged: () => boolean, onReset: () => void) {
  const [held, setHeld] = useState(false);
  const pressedAt = useRef(0);
  const letGo = () => setHeld(false);
  const restore = () => {
    letGo();
    onReset();
  };
  const press = () => {
    if (justDragged()) {
      return;
    }
    const now = Date.now();
    const twice = now - pressedAt.current < DOUBLE_PRESS_MS;
    pressedAt.current = twice ? 0 : now;
    if (twice) {
      restore();
    } else {
      setHeld((was) => !was);
    }
  };
  return { held, press, restore, letGo };
}

/** The seam between two panels or two columns, and the reader's grip on it: drag
 *  it, press it to take it with the remote, press it twice or hold it to put its
 *  two sides back where they started. */
function Seam(props: Readonly<SeamProps>) {
  const { variant, orientation, label, disabled, share } = props;
  const CURSOR = useStyles(CURSORDefinition);
  const { handlers, justDragged } = useSeamDrag(props);
  const { held, press, restore, letGo } = useSeamHold(justDragged, props.onReset);
  useResizableKeys({
    held,
    orientation,
    onNudge: (towards) => {
      props.onBegin();
      props.onDrag(towards * STEP, true);
    },
    onRelease: letGo,
  });

  // Worn by the control as well as by the strip around it: react-native-web
  // gives a pressable a pointer of its own.
  const cursor = disabled ? undefined : CURSOR[orientation];
  return (
    <Box
      {...(disabled ? null : handlers)}
      shrink={0}
      z={2}
      {...grabBox(variant, orientation)}
      style={cursor}
    >
      <Focusable
        label={label}
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
        role="adjustable"
        value={{ min: 0, max: 100, now: share, text: `${share}%` }}
        disabled={disabled}
        ring={false}
        focusScale={1}
        sv={seam}
        vars={{ held, variant }}
        style={cursor}
        onPress={press}
        onLongPress={restore}
        onBlur={letGo}
      >
        {({ slots }) => <SeamFace variant={variant} orientation={orientation} slots={slots} />}
      </Focusable>
    </Box>
  );
}

export type { SeamProps };
export { Seam };
