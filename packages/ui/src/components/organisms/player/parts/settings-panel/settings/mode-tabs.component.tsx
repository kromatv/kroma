import type { MessageKey } from '@kromatv/i18n';
import { Pressable } from 'react-native';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import type { PlayerSubCapabilities } from '#ui/components/organisms/player/media-types';
import { type ColorValue, styles, useStyles } from '#ui/core';
import { a11yState } from '#ui/lib/a11y/a11y';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { useT } from '#ui/services/i18n';
import type { GenerationMode } from './generation-form.hook';
import { stepKeys } from './step-keys';

const MODES: readonly { mode: GenerationMode; label: MessageKey; hint: MessageKey }[] = [
  {
    mode: 'transcribe',
    label: 'player.subModeTranscribe',
    hint: 'player.subModeTranscribeHint',
  },
  { mode: 'translate', label: 'player.subModeTranslate', hint: 'player.subModeTranslateHint' },
];

interface ModeTabsProps {
  mode: GenerationMode;
  /** What the server can do: a mode it does not offer is drawn disabled. */
  caps: PlayerSubCapabilities | null;
  onPick: (mode: GenerationMode) => void;
  onTurn: () => void;
}

/** The two ways to make a subtitle: ◀▶ turns between them, a press picks directly. */
export function ModeTabs({ mode, caps, onPick, onTurn }: Readonly<ModeTabsProps>) {
  const s = useStyles(definition);
  const t = useT();

  return (
    <Focusable autoFocus label={t('player.subGenerate')} onKey={stepKeys(onTurn)} style={s.tabs}>
      {MODES.map((tab) => (
        <ModeTab
          key={tab.mode}
          mode={tab.mode}
          on={tab.mode === mode}
          offered={Boolean(caps?.[tab.mode])}
          label={t(tab.label)}
          hint={t(tab.hint)}
          onPick={onPick}
        />
      ))}
    </Focusable>
  );
}

type Look = 'on' | 'off' | 'disabled';

const INK: Record<Look, ColorValue> = { on: 'accentInk', off: 'text/75', disabled: 'text/40' };

interface ModeState {
  on: boolean;
  offered: boolean;
}

function lookOf({ on, offered }: ModeState): Look {
  if (!offered) {
    return 'disabled';
  }
  return on ? 'on' : 'off';
}

interface ModeTabProps extends ModeState {
  mode: GenerationMode;
  label: string;
  hint: string;
  onPick: (mode: GenerationMode) => void;
}

function ModeTab({ mode, on, offered, label, hint, onPick }: Readonly<ModeTabProps>) {
  const s = useStyles(definition);
  const look = lookOf({ on, offered });

  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={() => onPick(mode)}
      disabled={!offered}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...a11yState({ selected: on, disabled: !offered })}
      style={[s.tab, s[look]]}
    >
      <Text variant="strongTv" color={INK[look]}>
        {label}
      </Text>
      <Text variant="footnoteTv" style={s.hint} color={INK[look]}>
        {hint}
      </Text>
    </Pressable>
  );
}

const definition = styles({
  tabs: { row: true, gap: 10, mb: 14, radius: 'xl' },
  tab: { flex: 1, radius: 'xl', px: 18, py: 14 },
  hint: { opacity: 0.75 },
  on: { bg: 'accent' },
  off: { bg: 'tint/5' },
  disabled: { bg: 'tint/4' },
});
