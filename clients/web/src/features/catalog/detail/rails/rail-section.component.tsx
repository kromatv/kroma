import { classes, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { page } from '#web/shared/ui';

const s = styles({ section: { mt: 44 } });

/** A titled band under the episodes or the cast, `titleGap` over what it holds. */
export function RailSection({
  title,
  titleGap,
  children,
}: Readonly<{ title: string; titleGap: number; children: ReactNode }>) {
  return (
    <section className={classes(s.section)}>
      <h2 className={classes(page.gutter)}>
        <Text variant="h2" mb={titleGap}>
          {title}
        </Text>
      </h2>
      {children}
    </section>
  );
}
