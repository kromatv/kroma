import type { ReactNode } from 'react';
import { Text } from '#ui/components/atoms/text';

type CellFace = 'body' | 'foot' | 'head' | 'sorted';

const INK = { body: 'textMuted', foot: 'text', head: 'textDim', sorted: 'accent' } as const;

const ROLE = { body: 'body', foot: 'body', head: 'overline', sorted: 'overline' } as const;

function CellText({ face, children }: Readonly<{ face: CellFace; children: ReactNode }>) {
  if (typeof children !== 'string') {
    return children;
  }
  return (
    <Text variant={ROLE[face]} color={INK[face]} lines={1}>
      {children}
    </Text>
  );
}

export { CellText };
