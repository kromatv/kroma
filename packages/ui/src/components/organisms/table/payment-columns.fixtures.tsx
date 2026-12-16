import { type ReactNode, useMemo, useState } from 'react';
import { Checkbox } from '#ui/components/atoms/checkbox';
import { Menu } from '#ui/components/organisms/menu';
import { useCopy } from '#ui/lib/dom/use-copy.hook';
import {
  byEmail,
  capitalized,
  dollars,
  FIELDS,
  matching,
  PAYMENTS,
  type Payment,
  pageOf,
  withoutRows,
  withRows,
} from './payments.fixtures';
import type { SortColumn, TableColumn } from './table.component';

const noop = () => {};

export function usePayments(pageSize = PAYMENTS.length) {
  const [sort, setSort] = useState<readonly SortColumn[]>([]);
  const [filter, setFilter] = useState('');
  const [visible, setVisible] = useState<readonly string[]>(FIELDS);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [page, setPage] = useState(1);
  const matched = useMemo(() => byEmail(matching(PAYMENTS, filter), sort), [filter, sort]);
  return {
    ...pageOf(matched, page, pageSize),
    matched,
    sort,
    setSort,
    filter,
    setFilter,
    visible,
    setVisible,
    selected,
    setSelected,
    setPage,
  };
}

export type PaymentsView = ReturnType<typeof usePayments>;

export interface PaymentColumn {
  id: string;
  box: TableColumn;
  head: (view: PaymentsView) => ReactNode;
  cell: (payment: Payment, view: PaymentsView) => ReactNode;
}

function PageCheck({ view }: Readonly<{ view: PaymentsView }>) {
  const ids = view.rows.map((payment) => payment.id);
  const picked = ids.filter((id) => view.selected.includes(id)).length;
  const all = ids.length > 0 && picked === ids.length;
  return (
    <Checkbox
      label="Select all"
      checked={all}
      indeterminate={picked > 0 && !all}
      onCheckedChange={(next) =>
        view.setSelected(next ? withRows(view.selected, ids) : withoutRows(view.selected, ids))
      }
    />
  );
}

function RowCheck({ payment, view }: Readonly<{ payment: Payment; view: PaymentsView }>) {
  const ids = [payment.id];
  return (
    <Checkbox
      label="Select row"
      checked={view.selected.includes(payment.id)}
      onCheckedChange={(next) =>
        view.setSelected(next ? withRows(view.selected, ids) : withoutRows(view.selected, ids))
      }
    />
  );
}

export function PaymentActions({ payment }: Readonly<{ payment: Payment }>) {
  const { copy } = useCopy();
  return (
    <Menu.Root label="Open menu" align="end">
      <Menu.Trigger icon="dots" />
      <Menu.Group>
        <Menu.GroupLabel>Actions</Menu.GroupLabel>
        <Menu.Item onSelect={() => copy(payment.id)}>Copy payment ID</Menu.Item>
      </Menu.Group>
      <Menu.Separator />
      <Menu.Group>
        <Menu.Item onSelect={noop}>View customer</Menu.Item>
        <Menu.Item onSelect={noop}>View payment details</Menu.Item>
      </Menu.Group>
    </Menu.Root>
  );
}

const STATUS: TableColumn = { width: 132 };
const EMAIL: TableColumn = { flex: 1, min: 200 };
const AMOUNT: TableColumn = { width: 112, align: 'end' };

const STATUS_COLUMN: PaymentColumn = {
  id: 'status',
  box: STATUS,
  head: () => 'Status',
  cell: (payment) => capitalized(payment.status),
};

const AMOUNT_COLUMN: PaymentColumn = {
  id: 'amount',
  box: AMOUNT,
  head: () => 'Amount',
  cell: (payment) => dollars(payment.amount),
};

const emailColumn = (box: TableColumn): PaymentColumn => ({
  id: 'email',
  box,
  head: () => 'Email',
  cell: (payment) => payment.email.toLowerCase(),
});

const SELECT_COLUMN: PaymentColumn = {
  id: 'select',
  box: { width: 56 },
  head: (view) => <PageCheck view={view} />,
  cell: (payment, view) => <RowCheck payment={payment} view={view} />,
};

const ACTIONS_COLUMN: PaymentColumn = {
  id: 'actions',
  box: { width: 64, align: 'end' },
  head: () => null,
  cell: (payment) => <PaymentActions payment={payment} />,
};

export const FORMATTED_COLUMNS = [STATUS_COLUMN, emailColumn(EMAIL), AMOUNT_COLUMN];

export const ACTION_COLUMNS = [...FORMATTED_COLUMNS, ACTIONS_COLUMN];

export const SORTED_COLUMNS = [
  STATUS_COLUMN,
  emailColumn({ ...EMAIL, column: 'email' }),
  AMOUNT_COLUMN,
  ACTIONS_COLUMN,
];

export const SELECT_COLUMNS = [SELECT_COLUMN, ...ACTION_COLUMNS];

export const ALL_COLUMNS = [SELECT_COLUMN, ...SORTED_COLUMNS];
