import { Row } from '@kromatv/ui/kit/atoms/box';
import { Text, type TextProps } from '@kromatv/ui/kit/atoms/text';
import type { ReactNode } from 'react';

interface KeyHintProps {
  label: string;
  labelGap: TextProps['ms'];
  children: ReactNode;
}

/** Key caps, then what they do in a quiet line beside them. */
export function KeyHint({ label, labelGap, children }: Readonly<KeyHintProps>) {
  return (
    <Row gap={3} align="center">
      {children}
      <Text variant="meta" color="textDim" ms={labelGap}>
        {label}
      </Text>
    </Row>
  );
}
