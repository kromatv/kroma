import { PageHeader, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { RealtimeBadge } from '#admin/shared/page/realtime-badge.component';
import { ToolbarRoomContext } from '#admin/shared/console/toolbar-room';

interface ConsoleHeaderProps {
  title: string;
  suffix?: string;
  subtitle?: string;
  aside?: ReactNode;
  live?: boolean;
}

function quietLine(parts: readonly (string | undefined)[]): string | undefined {
  const shown = parts.flatMap((part) => (part?.trim() ? [part.trim()] : []));
  return shown.length > 0 ? shown.join(' · ') : undefined;
}

interface HeadingText extends Pick<ConsoleHeaderProps, 'suffix' | 'subtitle'> {
  phone: boolean;
}

function headingLines({ phone, suffix, subtitle }: Readonly<HeadingText>) {
  return phone ? { under: quietLine([suffix, subtitle]) } : { suffix, under: subtitle };
}

/** A console page's heading and what goes beside it, `aside`, at the end of
 *  the title's line: for a `live` page the badge that says it follows the
 *  server by itself, which a phone has no room for. On a phone `suffix` leaves
 *  the heading's line for the one under it, so a count never wraps a short
 *  title onto two lines. */
export function ConsoleHeader({
  title,
  suffix,
  subtitle,
  aside,
  live,
}: Readonly<ConsoleHeaderProps>) {
  const phone = useBreakpoint() === 'base';
  const beside = live && !phone ? <RealtimeBadge /> : aside;
  const lines = headingLines({ phone, suffix, subtitle });
  return (
    <PageHeader.Root>
      <PageHeader.Title suffix={lines.suffix}>{title}</PageHeader.Title>
      {lines.under ? <PageHeader.Subtitle>{lines.under}</PageHeader.Subtitle> : null}
      {beside ? (
        <PageHeader.Actions>
          <ToolbarRoomContext value="header">{beside}</ToolbarRoomContext>
        </PageHeader.Actions>
      ) : null}
    </PageHeader.Root>
  );
}
