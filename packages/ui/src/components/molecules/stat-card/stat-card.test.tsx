// @vitest-environment jsdom
import { StatCard } from '#ui/components/molecules/stat-card';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { declared } from '#ui/testing';

afterEach(cleanup);

describe('StatCard.Value', () => {
  it('lets the unit go under a number that leaves it no room', () => {
    render(<StatCard.Value unit="of 20 GB">1.2 GB</StatCard.Value>);

    const line = screen.getByText('1.2 GB').parentElement;

    expect(line).not.toBeNull();
    expect(line && declared(line, 'flex-wrap')).toBe('wrap');
  });
});
