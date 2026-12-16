import { useLayoutEffect, useRef } from 'react';
import type { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type FocusHandle, Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor, useSv } from '#ui/core';
import { typeSpec } from '#ui/core/tokens';
import { bySize } from '#ui/lib/field/field-shell';
import { type DayLook, useCalendarDays } from './calendar-context';

const calendarDayVariants = svFor<{ root: StyleDecl; label: StyleDecl; hint: StyleDecl }>()({
  slots: {
    root: { center: true, _hover: { bg: 'tint/10' }, _press: { bg: 'tint/18' } },
    label: {
      font: 'ui',
      fontWeight: '500',
      color: 'text',
      _disabled: { color: 'text/30', textDecorationLine: 'line-through' },
    },
    hint: { font: 'ui', fontSize: typeSpec.overline.size, color: 'textDim' },
  },
  variants: {
    size: bySize((m) => ({
      root: { w: m.height, h: m.height, radius: m.radius },
      label: { fontSize: m.fontSize, lineHeight: m.line },
    })),
    look: {
      plain: {},
      today: { root: { bg: 'tint/8' }, label: { color: 'accentText', fontWeight: '700' } },
      selected: {
        root: { bg: 'accent', _hover: { bg: 'accentHover' }, _press: { bg: 'accentPress' } },
        label: { color: 'accentInk', fontWeight: '700' },
        hint: { color: 'accentInk' },
      },
      middle: {
        root: { bg: 'accentSoft', radius: 0, _hover: { bg: 'accentSoftHover' } },
        label: { color: 'accentText' },
      },
      outside: { label: { color: 'textDim' } },
    },
  },
  defaults: { size: 'md', look: 'plain' },
});

interface DayProps {
  date: string;
  look: DayLook;
  today: boolean;
  unavailable: boolean;
  tabbable: boolean;
  autoFocus: boolean;
}

function useDayTarget(date: string) {
  const { register } = useCalendarDays('Day');
  const handle = useRef<FocusHandle>(null);
  const view = useRef<View>(null);
  useLayoutEffect(() => register(date, handle, view), [date, register]);
  return { handle, view };
}

type DaySlots = ReturnType<typeof calendarDayVariants>;

function DayFace({ date, slots }: Readonly<{ date: string; slots: DaySlots }>) {
  const { names, hintOf } = useCalendarDays('Day');
  const hint = hintOf(date);
  return (
    <>
      <Text style={slots.label}>{names.dayNumber(date)}</Text>
      {hint ? <Text style={slots.hint}>{hint}</Text> : null}
    </>
  );
}

function CalendarDay({ date, look, today, unavailable, tabbable, autoFocus }: Readonly<DayProps>) {
  const { size, nameOf, press, focused } = useCalendarDays('Day');
  const { handle, view } = useDayTarget(date);
  return (
    <Focusable
      ref={view}
      focusHandle={handle}
      role="gridcell"
      selected={look === 'selected' || look === 'middle'}
      label={nameOf({ date, today })}
      disabled={unavailable}
      tabbable={tabbable}
      autoFocus={autoFocus}
      onPress={() => press(date)}
      onFocus={() => focused(date)}
      sv={calendarDayVariants}
      vars={{ size, look }}
    >
      {({ slots }) => <DayFace date={date} slots={slots} />}
    </Focusable>
  );
}

function OutsideDay({ date, drawn }: Readonly<{ date: string; drawn: boolean }>) {
  const { size, names } = useCalendarDays('Day');
  const slots = useSv(calendarDayVariants)({ size, look: 'outside' });
  return (
    <Box aria-hidden style={slots.root}>
      {drawn ? <Text style={slots.label}>{names.dayNumber(date)}</Text> : null}
    </Box>
  );
}

export { CalendarDay, calendarDayVariants, OutsideDay };
