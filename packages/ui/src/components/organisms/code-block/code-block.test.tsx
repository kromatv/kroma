// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { CopyButton } from '#ui/components/molecules/copy-button';
import { CodeBlock } from './code-block.component';

beforeEach(() => {
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

afterEach(cleanup);

const SNIPPET = '<Button label="Play" />\n\nconst play = () => undefined;';

const asWritten = { normalizer: (text: string) => text };

function drawAlone() {
  return render(<CodeBlock.Panel>{'x'}</CodeBlock.Panel>);
}

function block(panel: ReactNode) {
  return render(<CodeBlock.Root>{panel}</CodeBlock.Root>);
}

describe('<CodeBlock.Panel>', () => {
  it('paints a token per run of TSX, so a theme swap reaches it', async () => {
    block(<CodeBlock.Panel language="tsx">{'const a = 1;'}</CodeBlock.Panel>);

    expect(await screen.findByText('const')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });

  it('shows TSX as plain text until the parser has loaded', () => {
    block(<CodeBlock.Panel language="tsx">{'const a = 1;'}</CodeBlock.Panel>);

    expect(screen.getByText('const a = 1;')).toBeTruthy();
  });

  it('leaves text that names no language in one run', async () => {
    render(
      <CodeBlock.Root>
        <CodeBlock.Panel language="tsx">{'const a = 1;'}</CodeBlock.Panel>
        <CodeBlock.Panel>{'let b = 2;'}</CodeBlock.Panel>
      </CodeBlock.Root>,
    );

    await screen.findByText('const');

    expect(screen.getByText('let b = 2;')).toBeTruthy();
  });

  it('draws no line numbers unless asked', () => {
    block(<CodeBlock.Panel>{SNIPPET}</CodeBlock.Panel>);

    expect(screen.queryByText('1')).toBeNull();
  });

  it('numbers every line when asked, a blank one included', () => {
    block(<CodeBlock.Panel lineNumbers>{SNIPPET}</CodeBlock.Panel>);

    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('numbers from the start line and pads the gutter to the widest number', () => {
    const code = Array.from({ length: 11 }, (_, at) => `line${at}`).join('\n');

    block(
      <CodeBlock.Panel lineNumbers startLine={995}>
        {code}
      </CodeBlock.Panel>,
    );

    expect(screen.getByText(' 995', asWritten)).toBeTruthy();
    expect(screen.getByText('1005', asWritten)).toBeTruthy();
  });

  it('drops the blank lines at either end and keeps the first line indented', () => {
    block(<CodeBlock.Panel lineNumbers>{'\n\n  if (ready) {\n  }\n\n'}</CodeBlock.Panel>);

    expect(screen.getByText('  if (ready) {', asWritten)).toBeTruthy();
    expect(screen.queryByText('3')).toBeNull();
  });

  it('draws each written line, marking the added and removed ones', () => {
    block(
      <CodeBlock.Panel>
        <CodeBlock.Line>{'export function Greeting() {'}</CodeBlock.Line>
        <CodeBlock.Line variant="removed">{'  return <p>Hello</p>'}</CodeBlock.Line>
        <CodeBlock.Line variant="added">{'  return <p>Hello!</p>'}</CodeBlock.Line>
      </CodeBlock.Panel>,
    );

    expect(screen.getByText('  return <p>Hello</p>', asWritten)).toBeTruthy();
    expect(screen.getByText('- ', asWritten)).toBeTruthy();
    expect(screen.getByText('+ ', asWritten)).toBeTruthy();
    expect(screen.getAllByText('  ', asWritten)).toHaveLength(1);
  });

  it('keeps no mark column where no line is part of a diff', () => {
    block(
      <CodeBlock.Panel>
        <CodeBlock.Line>{'images: {'}</CodeBlock.Line>
        <CodeBlock.Line variant="highlighted">{'  reactCompiler: true,'}</CodeBlock.Line>
      </CodeBlock.Panel>,
    );

    expect(screen.queryByText('  ', asWritten)).toBeNull();
    expect(screen.getByText('  reactCompiler: true,', asWritten)).toBeTruthy();
  });

  it('keeps each number beside its own line when the lines wrap', () => {
    block(
      <CodeBlock.Panel lineNumbers wrap>
        {'first\nsecond'}
      </CodeBlock.Panel>,
    );

    const row = screen.getByText('2').parentElement?.parentElement;

    expect(row?.textContent).toBe('2second');
  });

  it('refuses to draw outside a <CodeBlock.Root>', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(drawAlone).toThrow('<CodeBlock.Panel> must be used inside <CodeBlock.Root>');
  });
});

describe('<CodeBlock.Root>', () => {
  it('draws a header with its title, and actions that copy', async () => {
    render(
      <CodeBlock.Root>
        <CodeBlock.Header>
          <CodeBlock.Title icon="terminal-2">Terminal</CodeBlock.Title>
          <CodeBlock.Actions>
            <CopyButton value="pnpm add ai" iconOnly label="Copy" />
          </CodeBlock.Actions>
        </CodeBlock.Header>
        <CodeBlock.Panel>{'$ pnpm add ai'}</CodeBlock.Panel>
      </CodeBlock.Root>,
    );

    fireEvent.click(await screen.findByLabelText('Copy'));

    expect(screen.getByText('Terminal')).toBeTruthy();
    expect(window.navigator.clipboard.writeText).toHaveBeenCalledWith('pnpm add ai');
  });

  it('floats actions written straight inside it over the panel', async () => {
    render(
      <CodeBlock.Root>
        <CodeBlock.Actions>
          <CopyButton value="done" iconOnly label="Copy" />
        </CodeBlock.Actions>
        <CodeBlock.Panel>{'Done in 2.8s'}</CodeBlock.Panel>
      </CodeBlock.Root>,
    );

    const copy = await screen.findByLabelText('Copy');

    expect(copy.compareDocumentPosition(screen.getByText('Done in 2.8s'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('draws its footer under the panel', () => {
    render(
      <CodeBlock.Root size="sm" tone="danger">
        <CodeBlock.Panel>{'TypeError'}</CodeBlock.Panel>
        <CodeBlock.Footer>
          <Button label="Show more" onPress={() => undefined} />
        </CodeBlock.Footer>
      </CodeBlock.Root>,
    );

    const more = screen.getByText('Show more');

    expect(screen.getByText('TypeError').compareDocumentPosition(more)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
