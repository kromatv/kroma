import type { ReactNode } from 'react';
import { Focusable } from '#ui/components/atoms/focusable';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { styles, sv, useSv } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { FocusWithin } from '#ui/lib/focus/focus-within.hook';
import { useT } from '#ui/services/i18n';
import type { SeekBarProps } from './seek-bar.component';

const seekFocus = sv({ base: { _focus: { ring: 'focusWash' } } });

const sDefinition = styles({ bar: { row: true, align: 'center', radius: 'pill' } });

const NUDGES: Partial<Record<string, -1 | 1>> = { left: -1, right: 1 };

interface SeekStopProps extends Pick<SeekBarProps, 'dur' | 'elapsed' | 'onActivate' | 'onNudge'> {
  shown: number;
  scale: number;
  within: FocusWithin;
  children: ReactNode;
}

/** The seek bar as the remote and a screen reader meet it: one slider, stepped
 * with ◀ and ▶. */
export function SeekStop(props: Readonly<SeekStopProps>) {
  const { dur, shown, scale, within, onNudge } = props;
  const s = useStyles(sDefinition);
  const lit = useSv(seekFocus)(undefined, { focus: within.focused }).root;
  const t = useT();
  const px = scaler(scale);
  return (
    <Focusable
      ring={false}
      // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
      role="adjustable"
      label={t('player.seekBar')}
      value={{ min: 0, max: Math.round(dur), now: Math.round(shown), text: props.elapsed }}
      onPress={props.onActivate}
      onFocus={within.onFocus}
      onBlur={within.onBlur}
      onKey={(direction) => {
        const step = NUDGES[direction];
        if (step) {
          onNudge(step);
        }
        return step != null;
      }}
      style={[s.bar, { gap: px(4), height: px(18), paddingHorizontal: px(2) }, lit]}
    >
      {props.children}
    </Focusable>
  );
}
