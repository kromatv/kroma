import { PageHeader, Row, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

interface ConsoleHeaderProps {
  title: string;
  suffix?: string;
  subtitle?: string;
  aside: ReactNode;
}

/** A console page's heading and what goes beside it: `aside` is pinned to the
 *  far end where there is room, and laid under the heading on a phone, where
 *  pinning it would leave it alone on a line of its own at the right edge. */
export function ConsoleHeader({ title, suffix, subtitle, aside }: Readonly<ConsoleHeaderProps>) {
  const phone = useBreakpoint() === 'base';
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title suffix={suffix}>{title}</PageHeader.Title>
        {subtitle ? <PageHeader.Subtitle>{subtitle}</PageHeader.Subtitle> : null}
        {phone ? null : <PageHeader.Actions>{aside}</PageHeader.Actions>}
      </PageHeader.Root>
      {phone ? (
        <Row wrap gap={12} mt={14}>
          {aside}
        </Row>
      ) : null}
    </>
  );
}
