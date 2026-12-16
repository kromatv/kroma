import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import {
  AMBIENT_MODES,
  type AmbientMode,
  ambientLabel,
} from '#ui/components/organisms/player/lib/ambient-light';
import { useStyles } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { useT } from '#ui/services/i18n';
import { panel } from './panel-style';
import { SelectRow } from './select-row.component';

interface AmbientPanelProps {
  value: AmbientMode;
  onSelect: (mode: AmbientMode) => void;
  onBack: () => void;
}

/** The glow picker: off, or one of the four speeds a light follows the film at. */
export function AmbientPanel({ value, onSelect, onBack }: Readonly<AmbientPanelProps>) {
  const panelScoped = useStyles(panel);
  const t = useT();
  const pick = (i: number) => {
    const mode = AMBIENT_MODES[i];
    if (mode) {
      onSelect(mode);
    }
    onBack();
  };

  return (
    <Box>
      <FocusColumn style={panelScoped.panelList}>
        {AMBIENT_MODES.map((mode, i) => (
          <SelectRow
            key={mode}
            index={i}
            label={ambientLabel(t, mode)}
            selected={mode === value}
            onActivate={pick}
          />
        ))}
      </FocusColumn>
      <Text style={panelScoped.panelHint}>{t('player.ambientHint')}</Text>
    </Box>
  );
}
