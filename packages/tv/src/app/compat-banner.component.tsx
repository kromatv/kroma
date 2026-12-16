import { useT } from '@kromatv/ui';
import { Box, Icon, Text } from '@kromatv/ui/kit';
import { CLIENT_BUILD } from '#tv/shared/device/client-build';
import { useConnection } from '#tv/shared/providers/connection';

// Drawn with the KIT, not a DOM element: React Native has no `<output>` host
// component or `position: fixed`, which would red-box the native TV clients.
// The warning sign is a glyph, not "⚠", which tvOS renders as emoji.

export function CompatBanner() {
  const { compat, serverVersion } = useConnection();
  const t = useT();
  if (compat !== 'server-outdated') {
    return null;
  }
  return (
    <Box
      absolute
      top={0}
      start={0}
      end={0}
      z={9999}
      row
      center
      gap={10}
      px={24}
      py={10}
      bg={WARN_BG}
      pointerEvents="none"
      accessibilityRole="alert"
    >
      <Icon name="alert-triangle" size={22} color="white" />
      <Text variant="labelTv" textAlign="center" color="white">
        {t('compat.serverOutdated', {
          server: serverVersion ?? '?',
          client: CLIENT_BUILD.version,
        })}
      </Text>
    </Box>
  );
}

const WARN_BG = '#8A5A00';
