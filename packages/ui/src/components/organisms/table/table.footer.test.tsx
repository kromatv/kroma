// @vitest-environment jsdom

import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createStyleTestHost } from '#ui/testing-style';
import { Table } from './table.component';

const styleHost = createStyleTestHost();

afterEach(cleanup);

function Invoices() {
  return (
    <Table.Root label="Invoices">
      <Table.Header>
        <Table.Row>
          <Table.Cell>Invoice</Table.Cell>
          <Table.Cell>Amount</Table.Cell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        <Table.Row>
          <Table.Cell>INV001</Table.Cell>
          <Table.Cell>$250.00</Table.Cell>
        </Table.Row>
      </Table.Body>
      <Table.Footer>
        <Table.Row>
          <Table.Cell>Total</Table.Cell>
          <Table.Cell>$2,500.00</Table.Cell>
        </Table.Row>
      </Table.Footer>
    </Table.Root>
  );
}

function last(nodes: readonly HTMLElement[]): HTMLElement {
  const node = nodes.at(-1);
  if (!node) {
    throw new Error('nothing to take the last of');
  }
  return node;
}

const isRule = (node: Element) => {
  const style = getComputedStyle(node);
  return style.position === 'absolute' && style.height === '1px';
};

describe('<Table.Footer>', () => {
  it('closes the table with a group of plain cells under its rows', () => {
    styleHost.render(<Invoices />);

    const groups = screen.getAllByRole('rowgroup');
    const footer = within(last(groups));

    expect(groups).toHaveLength(3);
    expect(footer.getAllByRole('cell')).toHaveLength(2);
    expect(footer.queryAllByRole('columnheader')).toHaveLength(0);
    expect(footer.getByText('Total')).toBeTruthy();
  });

  it('rules its first row off from the rows above it', () => {
    styleHost.render(<Invoices />);

    const total = last(screen.getAllByRole('row'));

    expect(Array.from(total.children).some(isRule)).toBe(true);
  });

  it('sets a string in the reading ink, a step up from the rows it sums', () => {
    styleHost.render(<Invoices />);

    const sum = getComputedStyle(screen.getByText('$2,500.00')).color;
    const row = getComputedStyle(screen.getByText('$250.00')).color;

    expect(sum).not.toBe(row);
  });
});
