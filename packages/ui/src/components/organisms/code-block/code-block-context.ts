import { partContext } from '#ui/lib/parts/part-context';

/** `sm` is the tighter block for tool and terminal output. */
type CodeBlockSize = 'sm' | 'md';

/** `danger` is for an error or a failed run. */
type CodeBlockTone = 'neutral' | 'danger';

interface CodeBlockState {
  size: CodeBlockSize;
  tone: CodeBlockTone;
  floating: boolean;
}

const [CodeBlockContext, useCodeBlock] = partContext<CodeBlockState>('CodeBlock.Root');

export type { CodeBlockSize, CodeBlockState, CodeBlockTone };
export { CodeBlockContext, useCodeBlock };
