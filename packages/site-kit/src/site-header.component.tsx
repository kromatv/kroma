import { useResponsive } from '@kromatv/ui/kit';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Logo } from '@kromatv/ui/kit/atoms/logo';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { ThemeSwitch } from '@kromatv/ui/kit/molecules/theme-switch';
import type { ReactNode } from 'react';

const EN = { system: 'Auto', light: 'Light', dark: 'Dark' };

const ROOM = { base: false, md: true };

function SiteName({ title }: Readonly<{ title: string }>) {
  return (
    <>
      <Box h={18} shrink={0}>
        <Divider vertical />
      </Box>
      <Text color="textMuted" variant="label" lines={1}>
        {title}
      </Text>
    </>
  );
}

/**
 * The site-wide header: the mark, this site's `title` where there is room for
 * it, and a theme switch.
 * `actions` are placed to the left of that switch.
 */
export function SiteHeader({ title, actions }: Readonly<{ title: string; actions?: ReactNode }>) {
  return (
    <Box bg="surface1">
      <Box px={16} py={14}>
        <Row gap={14} between w="100%" maxW={1080} mx="auto">
          <Row gap={12} minW={0} shrink={1}>
            <Logo size={26} />
            {useResponsive(ROOM) ? <SiteName title={title} /> : null}
          </Row>
          <Row gap={10} shrink={0}>
            {actions}
            <ThemeSwitch label="Theme" labels={EN} />
          </Row>
        </Row>
      </Box>
      <Divider />
    </Box>
  );
}
