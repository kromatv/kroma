import type { SortColumn } from './table.component';

export interface Payment {
  id: string;
  amount: number;
  status: 'pending' | 'processing' | 'success' | 'failed';
  email: string;
}

export const PAYMENTS: readonly Payment[] = [
  { id: 'm5gr84i9', amount: 316, status: 'success', email: 'ken99@example.com' },
  { id: '3u1reuv4', amount: 242, status: 'success', email: 'Abe45@example.com' },
  { id: 'derv1ws0', amount: 837, status: 'processing', email: 'Monserrat44@example.com' },
  { id: '5kma53ae', amount: 874, status: 'success', email: 'Silas22@example.com' },
  { id: 'bhqecj4p', amount: 721, status: 'failed', email: 'carmella@example.com' },
];

export type PaymentField = 'status' | 'email' | 'amount';

export const FIELDS: readonly PaymentField[] = ['status', 'email', 'amount'];

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function dollars(amount: number): string {
  return usd.format(amount);
}

export function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function byEmail(rows: readonly Payment[], sort: readonly SortColumn[]): Payment[] {
  const direction = sort.find((entry) => entry.column === 'email')?.direction;
  if (!direction) {
    return [...rows];
  }
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort(
    (a, b) => sign * a.email.localeCompare(b.email, 'en', { sensitivity: 'base' }),
  );
}

export function matching(rows: readonly Payment[], filter: string): Payment[] {
  const needle = filter.trim().toLowerCase();
  return rows.filter((row) => row.email.toLowerCase().includes(needle));
}

export interface PageOf {
  rows: Payment[];
  page: number;
  pageCount: number;
}

export function pageOf(rows: readonly Payment[], page: number, pageSize: number): PageOf {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const shown = Math.min(Math.max(1, page), pageCount);
  return { rows: rows.slice((shown - 1) * pageSize, shown * pageSize), page: shown, pageCount };
}

export function withRows(selected: readonly string[], ids: readonly string[]): string[] {
  return [...selected.filter((id) => !ids.includes(id)), ...ids];
}

export function withoutRows(selected: readonly string[], ids: readonly string[]): string[] {
  return selected.filter((id) => !ids.includes(id));
}
