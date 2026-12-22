import type { ThemeMode } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Icon, type IconName } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Menu } from '@kromatv/ui/kit/organisms/menu';
import { useThemeMode } from '#site/lib/use-theme-mode.hook';

interface ModeEntry {
  mode: ThemeMode;
  label: string;
  icon: IconName;
}

const SYSTEM: ModeEntry = { mode: 'system', label: 'System', icon: 'device-desktop' };

const MODES: readonly ModeEntry[] = [
  SYSTEM,
  { mode: 'light', label: 'Light', icon: 'sun' },
  { mode: 'dark', label: 'Dark', icon: 'moon' },
];

const RESTING = { glyph: 'textMuted', label: 'text' } as const;
const CHOSEN = { glyph: 'accentText', label: 'accentText' } as const;

function Choice({ entry, current }: Readonly<{ entry: ModeEntry; current: boolean }>) {
  const color = current ? CHOSEN : RESTING;
  return (
    <Row gap={10} align="center" px={4} py={2} minW={150}>
      <Icon name={entry.icon} size={16} color={color.glyph} />
      <Text variant="meta" color={color.label}>
        {entry.label}
      </Text>
      <Box flex />
      {current ? <Icon name="check" size={15} color="accentText" /> : null}
    </Row>
  );
}

/** The theme, from the header: one button showing the mode in force, opening the three to choose from. */
export function ThemeMenu() {
  const { mode, choose } = useThemeMode();
  const current = MODES.find((entry) => entry.mode === mode) ?? SYSTEM;
  return (
    <Menu.Root label={`Theme: ${current.label}`} align="end">
      <Menu.Trigger icon={current.icon} diameter={40} />
      {MODES.map((entry) => (
        <Menu.Item
          key={entry.mode}
          label={`${entry.label} theme`}
          onSelect={() => choose(entry.mode)}
        >
          <Choice entry={entry} current={entry.mode === mode} />
        </Menu.Item>
      ))}
    </Menu.Root>
  );
}
