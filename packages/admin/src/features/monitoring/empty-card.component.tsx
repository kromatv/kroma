import { Surface } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

type EmptyCardProps = Omit<ComponentProps<typeof EmptyNote>, 'size' | 'layout'>;

/** A card saying a list holds nothing, with the actions in `children` that
 *  would fill it. */
export function EmptyCard(note: Readonly<EmptyCardProps>) {
  return (
    <Surface radius="xl" pad="lg" border="border">
      <EmptyNote {...note} />
    </Surface>
  );
}
