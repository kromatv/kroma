import { Box, type IconName, IconWell, ListRow, Section, Spinner } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { Hold } from './hold-menu/hold-menu-props';

interface ServerRowProps {
  icon: IconName;
  name: string;
  note?: string | null;
  /** A way to a server rather than a server: its glyph is amber. */
  way?: boolean;
  disabled?: boolean;
  /** It was picked, and has not answered yet. */
  asked?: boolean;
  hold?: Hold;
  onPress(): void;
}

/** A server, or a way to one: its glyph, its name and where it is. */
export function ServerRow({
  icon,
  name,
  note,
  way = false,
  asked = false,
  hold,
  ...press
}: Readonly<ServerRowProps>) {
  return (
    <ListRow.Root {...press} {...hold} label={note ? `${name}, ${note}` : name}>
      <ListRow.Leading>
        <IconWell name={icon} size="sm" tone={way ? 'accent' : 'neutral'} />
      </ListRow.Leading>
      <ListRow.Label>{name}</ListRow.Label>
      {note ? <ListRow.Hint>{note}</ListRow.Hint> : null}
      {asked ? (
        <ListRow.Trailing>
          <Spinner size={18} color="textDim" />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}

/** The one line of a list that is still being looked for. */
export function SearchingRow({ children }: Readonly<{ children: string }>) {
  return (
    <ListRow.Root>
      <ListRow.Leading>
        <Box w={34} h={34} center>
          <Spinner size={18} color="textDim" />
        </Box>
      </ListRow.Leading>
      <ListRow.Hint>{children}</ListRow.Hint>
    </ListRow.Root>
  );
}

/** A titled list of servers, with what may be done to it at the title's end. */
export function ServerSection({
  title,
  action,
  children,
}: Readonly<{ title: string; action?: ReactNode; children: ReactNode }>) {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{title}</Section.Title>
        {action ? <Section.Actions>{action}</Section.Actions> : null}
      </Section.Header>
      <ListRow.Group>{children}</ListRow.Group>
    </Section.Root>
  );
}
