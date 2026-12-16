import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ScrollArea } from '#ui/components/atoms/scroll-area';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { GroupContext } from './attachment-context';

interface AttachmentGroupProps {
  /** Names the row. Given, the row is also one focus stop that the arrow keys
   *  scroll, for attachments with nothing in them to press. */
  label?: string;
  /** The <Attachment.Root>s, a horizontal one at a fixed width. */
  children: ReactNode;
}

/** Several attachments in one row that scrolls sideways, following the focus. */
function Group({ label, children }: Readonly<AttachmentGroupProps>) {
  return (
    <GroupContext value>
      <ScrollArea orientation="horizontal" focusable={label !== undefined} label={label}>
        <Box asChild row gap={8}>
          <FocusRegion>{children}</FocusRegion>
        </Box>
      </ScrollArea>
    </GroupContext>
  );
}

export type { AttachmentGroupProps };
export { Group };
