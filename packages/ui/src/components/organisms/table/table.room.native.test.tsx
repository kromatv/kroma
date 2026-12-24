// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KitProvider } from '#ui/configure';
import { createStyleRuntime } from '#ui/core/style-runtime';
import { StyleRuntimeProvider } from '#ui/core/style-context';
import { createTheme } from '#ui/core/theme';
import { mobileRadius } from '#ui/core/tokens';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { Table, type TableVariant } from './table.component';

afterEach(cleanup);

const FRAME_BORDER = 1;

function drawOnAPhone(variant?: TableVariant) {
  const runtime = createStyleRuntime({ theme: createTheme({ radius: mobileRadius }) });
  render(
    <KitProvider>
      <StyleRuntimeProvider runtime={runtime}>
        <Table.Root label="People" variant={variant} columns={[{ width: 200 }, { width: 100 }]}>
          <Table.Header>
            <Table.Row>
              <Table.Cell>Name</Table.Cell>
              <Table.Cell>Role</Table.Cell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            <Table.Row>
              <Table.Cell>Ada</Table.Cell>
              <Table.Cell>Owner</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table.Root>
      </StyleRuntimeProvider>
    </KitProvider>,
  );
}

const px = (value: string) => Number.parseFloat(value) || 0;

function roomBefore(role: 'columnheader' | 'cell') {
  const [cell] = screen.getAllByRole(role);
  const row = cell?.closest('[role="row"]');
  const band = row?.parentElement;
  return [cell, row, band]
    .filter((box) => box instanceof HTMLElement)
    .reduce((room, box) => room + px(getComputedStyle(box).paddingLeft), 0);
}

const ruleStart = () => {
  const row = screen.getByText('Ada').closest('[role="row"]');
  const rule = Array.from(row?.children ?? []).find(
    (box) => getComputedStyle(box).position === 'absolute',
  );
  return rule instanceof HTMLElement ? px(getComputedStyle(rule).left) : null;
};

describe('the room a table keeps at its corners', () => {
  it('starts the first word of a framed row where the curve of the frame ends', () => {
    drawOnAPhone();

    expect(roomBefore('columnheader') + FRAME_BORDER).toBeGreaterThanOrEqual(mobileRadius.xl);
  });

  it('rules a row from under its first word', () => {
    drawOnAPhone();

    expect(ruleStart()).toBe(roomBefore('cell') - MEMBER_INSET);
  });

  it('counts that room in the width the table stops shrinking at', () => {
    drawOnAPhone();

    expect(getComputedStyle(screen.getByRole('table')).minWidth).toBe('332px');
  });

  it('keeps a plain table flush with the text around it, its rules too', () => {
    drawOnAPhone('plain');

    expect(roomBefore('cell')).toBe(0);
    expect(ruleStart()).toBe(0);
  });
});
