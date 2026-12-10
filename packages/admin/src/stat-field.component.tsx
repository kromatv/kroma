import { type ColorValue, DataField, Row, Text } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';

interface StatFieldProps {
  label: string;
  ink?: ColorValue;
  bg?: ColorValue;
  style?: ComponentProps<typeof Text>['style'];
  children: ReactNode;
}

/** One figure on a session card: a small label over its value, the value on a
 *  tinted chip when `bg` is given. */
export function StatField({
  label,
  ink = 'textMuted',
  bg,
  style,
  children,
}: Readonly<StatFieldProps>) {
  const value = (
    <Text variant="meta" color={ink} style={style}>
      {children}
    </Text>
  );
  return (
    <DataField.Root size="sm">
      <DataField.Label>{label}</DataField.Label>
      {bg ? (
        <Row self="flex-start" radius="xs" px={9} py={3} bg={bg}>
          {value}
        </Row>
      ) : (
        value
      )}
    </DataField.Root>
  );
}
