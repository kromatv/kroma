import { classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { page } from '#web/shared/ui';

const sDefinition = styles({ section: { mt: 44 } });

/** A titled band under the episodes or the cast, `titleGap` over what it holds. */
export function RailSection({
  title,
  titleGap,
  children,
}: Readonly<{ title: string; titleGap: number; children: ReactNode }>) {
  const pageScoped = useStyles(page);
  const s = useStyles(sDefinition);
  return (
    <section className={classes(s.section)}>
      <h2 className={classes(pageScoped.gutter)}>
        <Text variant="h2" mb={titleGap}>
          {title}
        </Text>
      </h2>
      {children}
    </section>
  );
}
