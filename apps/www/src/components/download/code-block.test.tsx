// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CodeBlock } from './code-block.component';

afterEach(cleanup);

const promptsIn = (container: HTMLElement) =>
  container.querySelectorAll('.code-line-prompted').length;

describe('CodeBlock', () => {
  it('starts each command with a prompt that is not part of the text', () => {
    const { container } = render(<CodeBlock label="Terminal" code={'cd server\ncargo run'} />);

    expect(promptsIn(container)).toBe(2);
    expect(container.querySelector('code')?.textContent).toBe('cd server\ncargo run\n');
    expect(screen.getByRole('button').textContent).toBe('Copy');
  });

  it('puts no prompt in a file', () => {
    const { container } = render(<CodeBlock label="a.yml" code="services:" language="yaml" />);

    expect(promptsIn(container)).toBe(0);
    expect(container.querySelector('.code-flag')?.textContent).toBe('services:');
  });
});
