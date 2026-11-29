import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { TextField } from '#ui/components/atoms/text-field';
import { Pagination } from '#ui/components/molecules/pagination';
import { Menu } from '#ui/components/organisms/menu';
import {
  ACTION_COLUMNS,
  type PaymentColumn,
  type PaymentsView,
  SELECT_COLUMNS,
  SORTED_COLUMNS,
  usePayments,
} from './payment-columns.fixtures';
import { capitalized, FIELDS } from './payments.fixtures';
import { Table } from './table.component';

const HIDEABLE: readonly string[] = FIELDS;

interface PaymentsTableProps {
  view: PaymentsView;
  columns: readonly PaymentColumn[];
}

function Head({ view, columns }: Readonly<PaymentsTableProps>) {
  return (
    <Table.Header>
      <Table.Row>
        {columns.map((column) => (
          <Table.Cell key={column.id}>{column.head(view)}</Table.Cell>
        ))}
      </Table.Row>
    </Table.Header>
  );
}

function Rows({ view, columns }: Readonly<PaymentsTableProps>) {
  return (
    <Table.Body>
      {view.rows.map((payment) => (
        <Table.Row key={payment.id} selected={view.selected.includes(payment.id)}>
          {columns.map((column) => (
            <Table.Cell key={column.id}>{column.cell(payment, view)}</Table.Cell>
          ))}
        </Table.Row>
      ))}
    </Table.Body>
  );
}

export function PaymentsTable({ view, columns }: Readonly<PaymentsTableProps>) {
  const shown = columns.filter(
    (column) => !HIDEABLE.includes(column.id) || view.visible.includes(column.id),
  );
  return (
    <Box gap={12}>
      <Table.Root
        label="Payments"
        columns={shown.map((column) => column.box)}
        required
        sort={view.sort}
        onSortChange={view.setSort}
      >
        <Head view={view} columns={shown} />
        <Rows view={view} columns={shown} />
      </Table.Root>
      {view.rows.length === 0 ? (
        <Box align="center" py={24}>
          <Text variant="meta" color="textDim">
            No results.
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

export function EmailFilter({ view }: Readonly<{ view: PaymentsView }>) {
  return (
    <Box flex maxW={320}>
      <TextField
        label="Filter emails"
        placeholder="Filter emails..."
        value={view.filter}
        onValueChange={view.setFilter}
      />
    </Box>
  );
}

export function ColumnsMenu({ view }: Readonly<{ view: PaymentsView }>) {
  return (
    <Menu.Root label="Columns" align="end">
      <Menu.Trigger
        render={(bind) => (
          <Button variant="outline" label="Columns" iconRight="chevron-down" {...bind} />
        )}
      />
      <Menu.Group multiple value={view.visible} onValueChange={view.setVisible}>
        {FIELDS.map((field) => (
          <Menu.Item key={field} value={field}>
            {capitalized(field)}
          </Menu.Item>
        ))}
      </Menu.Group>
    </Menu.Root>
  );
}

export function PageSteps({ view }: Readonly<{ view: PaymentsView }>) {
  return (
    <Pagination.Root
      label="Payments"
      size="sm"
      page={view.page}
      pageCount={view.pageCount}
      onPageChange={view.setPage}
    >
      <Pagination.Previous label="Previous" />
      <Pagination.Next label="Next" />
    </Pagination.Root>
  );
}

export function SelectedCount({ view }: Readonly<{ view: PaymentsView }>) {
  const picked = view.matched.filter((payment) => view.selected.includes(payment.id)).length;
  return (
    <Text variant="meta" color="textDim">
      {`${picked} of ${view.matched.length} row(s) selected.`}
    </Text>
  );
}

export function RowActions() {
  const view = usePayments();
  return <PaymentsTable view={view} columns={ACTION_COLUMNS} />;
}

export function Paginated() {
  const view = usePayments(3);
  return (
    <Box gap={12}>
      <PaymentsTable view={view} columns={ACTION_COLUMNS} />
      <Box row justify="flex-end">
        <PageSteps view={view} />
      </Box>
    </Box>
  );
}

export function Sorted() {
  const view = usePayments();
  return <PaymentsTable view={view} columns={SORTED_COLUMNS} />;
}

export function Filtered() {
  const view = usePayments();
  return (
    <Box gap={12}>
      <EmailFilter view={view} />
      <PaymentsTable view={view} columns={SORTED_COLUMNS} />
    </Box>
  );
}

export function Toggled() {
  const view = usePayments();
  return (
    <Box gap={12}>
      <Box row align="center" justify="space-between" gap={12}>
        <EmailFilter view={view} />
        <ColumnsMenu view={view} />
      </Box>
      <PaymentsTable view={view} columns={SORTED_COLUMNS} />
    </Box>
  );
}

export function Selectable() {
  const view = usePayments();
  return (
    <Box gap={12}>
      <PaymentsTable view={view} columns={SELECT_COLUMNS} />
      <SelectedCount view={view} />
    </Box>
  );
}
