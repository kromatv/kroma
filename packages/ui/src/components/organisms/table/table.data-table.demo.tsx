import { Box } from '#ui/components/atoms/box';
import {
  ColumnsMenu,
  EmailFilter,
  PageSteps,
  PaymentsTable,
  SelectedCount,
} from './data-table.fixtures';
import { ALL_COLUMNS, usePayments } from './payment-columns.fixtures';

/**
 * shadcn's data table, with the kit's parts and plain state. The email field
 * filters, Columns hides a column from the header and every row at once, the
 * Email heading sorts, a checkbox picks a row and the one in the header picks
 * the page, each row's actions are a menu, and the steps page through three
 * payments at a time. Under a D-pad the sorting heading, each checkbox and each
 * row's menu are one stop apiece.
 *
 * @name Data table
 */
export default function PaymentsDataTable() {
  const view = usePayments(3);
  return (
    <Box gap={12}>
      <Box row align="center" justify="space-between" gap={12}>
        <EmailFilter view={view} />
        <ColumnsMenu view={view} />
      </Box>
      <PaymentsTable view={view} columns={ALL_COLUMNS} />
      <Box row align="center" justify="space-between" gap={12}>
        <SelectedCount view={view} />
        <PageSteps view={view} />
      </Box>
    </Box>
  );
}
