import { PageHeader, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface ConsoleHeaderProps {
  title: string;
  overline?: string;
  suffix?: string;
  subtitle?: string;
  aside?: ReactNode;
}

/** A console page's heading and what goes beside it: `aside` is pinned to the
 *  far end where there is room, and laid on ONE line under the heading on a
 *  phone, where pinning it would leave it alone on a line of its own at the
 *  right edge. `overline` names what the page belongs to, small, over the
 *  title. */
export function ConsoleHeader({
  title,
  overline,
  suffix,
  subtitle,
  aside,
}: Readonly<ConsoleHeaderProps>) {
  const phone = useBreakpoint() === 'base';
  return (
    <>
      <PageHeader.Root>
        {overline ? (
          <Text variant="overline" color="accentText" lines={1} mb={8}>
            {overline}
          </Text>
        ) : null}
        <PageHeader.Title suffix={suffix}>{title}</PageHeader.Title>
        {subtitle ? <PageHeader.Subtitle>{subtitle}</PageHeader.Subtitle> : null}
        {phone || !aside ? null : <PageHeader.Actions>{aside}</PageHeader.Actions>}
      </PageHeader.Root>
      {phone && aside ? (
        <Row gap={10} mt={14} align="center">
          {aside}
        </Row>
      ) : null}
    </>
  );
}
