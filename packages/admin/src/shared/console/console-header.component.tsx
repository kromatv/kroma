import { PageHeader, Text, useBreakpoint } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ToolbarRoomContext } from '#admin/shared/console/toolbar-room';

interface ConsoleHeaderProps {
  title: string;
  overline?: string;
  suffix?: string;
  subtitle?: string;
  aside?: ReactNode;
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
 *  the title's line. `overline` names what the page belongs to, small, over the
 *  title. On a phone `suffix` leaves the heading's line for the one under it,
 *  so a count never wraps a short title onto two lines. */
export function ConsoleHeader({
  title,
  overline,
  suffix,
  subtitle,
  aside,
}: Readonly<ConsoleHeaderProps>) {
  const phone = useBreakpoint() === 'base';
  const lines = headingLines({ phone, suffix, subtitle });
  return (
    <PageHeader.Root>
      {overline ? (
        <Text variant="overline" color="accentText" lines={1} mb={8}>
          {overline}
        </Text>
      ) : null}
      <PageHeader.Title suffix={lines.suffix}>{title}</PageHeader.Title>
      {lines.under ? <PageHeader.Subtitle>{lines.under}</PageHeader.Subtitle> : null}
      {aside ? (
        <PageHeader.Actions>
          <ToolbarRoomContext value="header">{aside}</ToolbarRoomContext>
        </PageHeader.Actions>
      ) : null}
    </PageHeader.Root>
  );
}
