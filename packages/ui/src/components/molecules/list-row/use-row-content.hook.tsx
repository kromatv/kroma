import { Children, isValidElement, type ReactNode } from 'react';
import { type IconName } from '#ui/components/atoms/icon';
import { IconWell, type IconWellSize } from '#ui/components/atoms/icon-well';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { sortParts } from '#ui/lib/parts/parts';
import { useMemberLead } from './list-group.component';
import { Leading, Trailing } from './list-row-parts.component';
import { leadInset, type RowTone } from './list-row-variants';

const WELL: Record<ControlSize, IconWellSize> = { sm: 'sm', md: 'sm', tv: 'tv' };

// `<ListRow.Leading>{maybe}</ListRow.Leading>` with nothing in it gives the `icon` its place back.
const filled = (child: ReactNode) =>
  isValidElement<{ children?: ReactNode }>(child) &&
  Children.toArray(child.props.children).length > 0;

function sort(children: ReactNode) {
  const [leading, trailing, content] = sortParts(children, Leading, Trailing);
  return { leading: leading.filter(filled), content, trailing: trailing.filter(filled) };
}

interface Head {
  icon: IconName | undefined;
  tone: RowTone;
}

function iconWell({ icon, tone }: Head, size: ControlSize): ReactNode {
  if (icon === undefined) {
    return null;
  }
  return (
    <Leading>
      <IconWell name={icon} size={WELL[size]} tone={tone} />
    </Leading>
  );
}

/** A row's children sorted into its head, middle and tail, the `icon` standing
 *  in for a head the caller left out. Tells the row's group about the head. */
export function useRowContent(children: ReactNode, head: Head, size: ControlSize) {
  const parts = sort(children);
  const leading = parts.leading.length > 0 ? parts.leading : iconWell(head, size);
  useMemberLead(leading === null ? null : leadInset(size));
  return { leading, content: parts.content, trailing: parts.trailing };
}
