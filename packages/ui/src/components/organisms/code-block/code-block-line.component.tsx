import type { CodeLineVariant } from './code-listing';

interface CodeBlockLineProps {
  /** The line's text, without its newline. */
  children: string;
  /** Defaults to `default`. `added` and `removed` draw a `+` or a `-` before the text. */
  variant?: CodeLineVariant;
}

/** One line of a <CodeBlock.Panel>, written as its DIRECT child. The panel
 *  reads it and draws it; written anywhere else it draws nothing. */
function Line(_props: Readonly<CodeBlockLineProps>) {
  return null;
}

export type { CodeBlockLineProps };
export { Line };
