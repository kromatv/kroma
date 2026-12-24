import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import type { SubtitleAppearance } from '#ui/components/organisms/player/lib/subtitle-appearance';
import {
  subtitleStyle,
  subtitleWindowStyle,
} from '#ui/components/organisms/player/lib/subtitle-style';
import { useStyleScope } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { gradient } from '#ui/lib/style/css';
import { useT } from '#ui/services/i18n';
import { AppearanceRow } from './appearance-row.component';
import { APPEARANCE_SETTINGS, type AppearanceSetting } from './appearance-settings';
import { ROW_INSET } from './panel-style';

interface SubtitleAppearancePanelProps {
  appearance: SubtitleAppearance;
  onAppearanceChange: (patch: Partial<SubtitleAppearance>) => void;
}

/**
 * A live preview above value rows for CEA-708's three layers: the text, the box
 * behind it, and the window the block sits in. ▲▼ move between rows, ◀▶ change
 * the focused row's value.
 */
export function SubtitleAppearancePanel({
  appearance,
  onAppearanceChange,
}: Readonly<SubtitleAppearancePanelProps>) {
  const rows = APPEARANCE_SETTINGS.filter(({ shown }) => shown?.(appearance) ?? true);

  return (
    <Box>
      <Preview appearance={appearance} />
      <FocusColumn style={{ gap: 10 }}>
        {rows.map((setting, i) => (
          <Setting
            key={setting.key}
            setting={setting}
            autoFocus={i === 0}
            appearance={appearance}
            onAppearanceChange={onAppearanceChange}
          />
        ))}
      </FocusColumn>
    </Box>
  );
}

interface SettingProps extends SubtitleAppearancePanelProps {
  setting: AppearanceSetting;
  autoFocus: boolean;
}

function Setting({
  setting: { label, stepped, control },
  autoFocus,
  appearance,
  onAppearanceChange,
}: Readonly<SettingProps>) {
  const t = useT();

  return (
    <AppearanceRow
      label={t(label)}
      autoFocus={autoFocus}
      onStep={(step) => onAppearanceChange(stepped(appearance, step))}
    >
      {control({ t, at: appearance, onChange: onAppearanceChange })}
    </AppearanceRow>
  );
}

function Preview({ appearance }: Readonly<{ appearance: SubtitleAppearance }>) {
  const scope = useStyleScope();
  const t = useT();

  return (
    <Box
      mx={ROW_INSET}
      minH={92}
      center
      radius="xl"
      borderWidth={1}
      border="white/6"
      px={20}
      py={16}
      mb={18}
      style={gradient('linear-gradient(135deg, #1c1c24, #0d0d11)')}
    >
      <Box style={subtitleWindowStyle(appearance, scope)}>
        <Text style={subtitleStyle(appearance, scope)}>{t('player.subPreview')}</Text>
      </Box>
    </Box>
  );
}
