import { Text } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShowColumns } from './show-columns.component';

const IPAD_ON_ITS_SIDE = 1366;

const rowAround = (words: string) => screen.getByText(words).parentElement?.parentElement;

const isCapped = (column: Element) => getComputedStyle(column).maxWidth.endsWith('px');

describe('the columns of a series page', () => {
  it('cap one of the two at most, or iOS gives neither any width', () => {
    windowWidth(IPAD_ON_ITS_SIDE);

    render(<ShowColumns info={<Text>Summary</Text>} episodes={<Text>Episodes</Text>} />);

    const columns = [...(rowAround('Summary')?.children ?? [])];
    expect(columns).toHaveLength(2);
    expect(columns.filter(isCapped)).toHaveLength(1);
  });
});
