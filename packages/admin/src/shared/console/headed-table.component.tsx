import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Table, type TableColumn, Text } from '@kromatv/ui/kit';
import type { ComponentProps, ReactNode } from 'react';

/** A column headed by a message, or by nothing above a row's own controls. */
export interface HeadedColumn extends TableColumn {
  labelKey: MessageKey | null;
}

type TableRootProps = Omit<ComponentProps<typeof Table.Root>, 'label' | 'columns' | 'children'>;

interface HeadedTableProps extends TableRootProps {
  labelKey: MessageKey;
  columns: readonly HeadedColumn[];
  children: ReactNode;
}

/** A table that names its columns from their messages; `children` are its rows. */
export function HeadedTable({ labelKey, columns, children, ...root }: Readonly<HeadedTableProps>) {
  const t = useT();
  return (
    <Table.Root label={t(labelKey)} columns={columns} {...root}>
      <Table.Header>
        <Table.Row>
          {columns.map((column, index) => (
            <Table.Cell key={column.labelKey ?? index}>
              {column.labelKey ? t(column.labelKey) : null}
            </Table.Cell>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body>{children}</Table.Body>
    </Table.Root>
  );
}

/** A cell holding nothing but text, small unless `variant` says otherwise. */
export function TextCell(props: Readonly<ComponentProps<typeof Text>>) {
  return (
    <Table.Cell>
      <Text variant="meta" {...props} />
    </Table.Cell>
  );
}
