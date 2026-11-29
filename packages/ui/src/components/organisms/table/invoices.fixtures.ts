import type { TableColumn } from './table.component';

export const INVOICES = [
  { invoice: 'INV001', status: 'Paid', amount: '$250.00', method: 'Credit Card' },
  { invoice: 'INV002', status: 'Pending', amount: '$150.00', method: 'PayPal' },
  { invoice: 'INV003', status: 'Unpaid', amount: '$350.00', method: 'Bank Transfer' },
  { invoice: 'INV004', status: 'Paid', amount: '$450.00', method: 'Credit Card' },
  { invoice: 'INV005', status: 'Paid', amount: '$550.00', method: 'PayPal' },
  { invoice: 'INV006', status: 'Pending', amount: '$200.00', method: 'Bank Transfer' },
  { invoice: 'INV007', status: 'Unpaid', amount: '$300.00', method: 'Credit Card' },
];

export const INVOICE_COLUMNS: readonly TableColumn[] = [
  { width: 100 },
  { flex: 1, min: 96 },
  { flex: 1, min: 128 },
  { width: 112, align: 'end' },
];
