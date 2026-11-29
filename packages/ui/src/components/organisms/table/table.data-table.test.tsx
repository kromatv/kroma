// @vitest-environment jsdom

import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { KitProvider } from '#ui/configure';
import { createInputTestHost } from '#ui/testing-input';
import { createStyleTestHost } from '#ui/testing-style';
import { Selectable, Sorted } from './data-table.fixtures';
import { Table } from './table.component';
import PaymentsDataTable from './table.data-table.demo';

const styleHost = createStyleTestHost();

const { clearPressGuard, render } = createInputTestHost({ wrapper: styleHost.Host });

afterEach(() => {
  cleanup();
  clearPressGuard();
  styleHost.pinDesignWidth();
});

function nth(elements: readonly HTMLElement[], at: number): HTMLElement {
  const element = elements[at];
  if (!element) {
    throw new Error(`nothing at ${at}`);
  }
  return element;
}

const bodyRows = () => screen.getAllByRole('row').slice(1);

const emails = () => bodyRows().map((row) => within(row).getByText(/@example\.com$/).textContent);

const rowChecks = () => screen.getAllByRole('checkbox', { name: 'Select row' });

const pageCheck = () => screen.getByRole('checkbox', { name: 'Select all' });

function pressOk(control: HTMLElement) {
  act(() => control.focus());
  fireEvent.keyDown(control, { key: 'Enter' });
  fireEvent.keyUp(control, { key: 'Enter' });
}

const stops = (row: HTMLElement) => row.querySelectorAll('[tabindex="0"]').length;

describe('<Table.Row selected>', () => {
  it('paints a picked row and leaves the others as they were', () => {
    render(
      <Table.Root label="Payments">
        <Table.Row selected>
          <Table.Cell>m5gr84i9</Table.Cell>
        </Table.Row>
        <Table.Row>
          <Table.Cell>3u1reuv4</Table.Cell>
        </Table.Row>
      </Table.Root>,
    );

    const rows = screen.getAllByRole('row');

    expect(getComputedStyle(nth(rows, 0)).backgroundColor).not.toBe(
      getComputedStyle(nth(rows, 1)).backgroundColor,
    );
  });
});

describe('the data table', () => {
  it('keeps each row to two stops, its checkbox and its menu', () => {
    render(<PaymentsDataTable />);

    expect(bodyRows().map(stops)).toEqual([2, 2, 2]);
  });

  it('makes the email heading the one stop that sorts', () => {
    render(<PaymentsDataTable />);

    const heading = nth(screen.getAllByRole('columnheader'), 2);

    expect(within(heading).getAllByRole('button')).toHaveLength(1);
  });

  it('sorts by email from its heading, turning around rather than clearing', () => {
    render(<Sorted />);

    const sorted = [0, 1, 2].map(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Email/ }));
      return emails()[0];
    });

    expect(sorted).toEqual(['abe45@example.com', 'silas22@example.com', 'abe45@example.com']);
  });

  it('picks a row with its checkbox, under a press and under OK', () => {
    render(<Selectable />);

    fireEvent.click(nth(rowChecks(), 0));
    pressOk(nth(rowChecks(), 1));

    expect(rowChecks().map((box) => box.getAttribute('aria-checked'))).toEqual([
      'true',
      'true',
      'false',
      'false',
      'false',
    ]);
    expect(screen.getByText('2 of 5 row(s) selected.')).toBeTruthy();
  });

  it('marks the header box mixed while only some of the page is picked', () => {
    render(<Selectable />);

    fireEvent.click(nth(rowChecks(), 0));

    expect(pageCheck().getAttribute('aria-checked')).toBe('mixed');
  });

  it('picks the whole page from the header, and puts it back', () => {
    render(<Selectable />);

    fireEvent.click(pageCheck());
    const all = screen.getByText('5 of 5 row(s) selected.');
    fireEvent.click(pageCheck());

    expect(all).toBeTruthy();
    expect(screen.getByText('0 of 5 row(s) selected.')).toBeTruthy();
  });

  it('filters the payments by email and says when nothing is left', () => {
    render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <PaymentsDataTable />
      </KitProvider>,
    );

    const field = screen.getByPlaceholderText('Filter emails...');
    fireEvent.change(field, { target: { value: 'SILAS' } });
    const kept = emails();
    fireEvent.change(field, { target: { value: 'nobody' } });

    expect(kept).toEqual(['silas22@example.com']);
    expect(screen.getByText('No results.')).toBeTruthy();
  });

  it('pages three payments at a time', () => {
    render(<PaymentsDataTable />);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(emails()).toEqual(['silas22@example.com', 'carmella@example.com']);
  });

  it('drops an unchecked column from the header and from every row', () => {
    render(<PaymentsDataTable />);

    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Status' }));

    expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull();
    expect(within(nth(bodyRows(), 0)).queryByText('Success')).toBeNull();
  });
});
