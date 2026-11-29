import { Menu } from '#ui/components/organisms/menu';
import type { TableColumn } from './table.component';

export const PRODUCTS = [
  { name: 'Wireless Mouse', price: '$29.99' },
  { name: 'Mechanical Keyboard', price: '$129.99' },
  { name: 'USB-C Hub', price: '$49.99' },
];

export const PRODUCT_COLUMNS: readonly TableColumn[] = [
  { flex: 1, min: 180 },
  { width: 120 },
  { width: 96, align: 'end' },
];

const noop = () => {};

export function ProductActions() {
  return (
    <Menu.Root label="Open menu" align="end" presentation="panel">
      <Menu.Trigger icon="dots" />
      <Menu.Item onSelect={noop}>Edit</Menu.Item>
      <Menu.Item onSelect={noop}>Duplicate</Menu.Item>
      <Menu.Separator />
      <Menu.Item tone="danger" onSelect={noop}>
        Delete
      </Menu.Item>
    </Menu.Root>
  );
}
