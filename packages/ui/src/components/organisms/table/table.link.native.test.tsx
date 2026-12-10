// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Table } from './table.component';

afterEach(cleanup);

describe('a table row that goes somewhere, on a platform with no document', () => {
  it('goes there through its press', () => {
    const onPress = vi.fn();
    render(
      <Table.Root label="History">
        <Table.Body>
          <Table.Row asChild onPress={onPress}>
            <View>
              <Table.Cell>Severance</Table.Cell>
            </View>
          </Table.Row>
        </Table.Body>
      </Table.Root>,
    );

    fireEvent.click(screen.getByText('Severance'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
