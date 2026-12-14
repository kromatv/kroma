import { Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

/** The small capitals over a section of a module's page. */
export function SectionLabel({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text variant="overline" color="textDim" mb={8}>
      {children}
    </Text>
  );
}
