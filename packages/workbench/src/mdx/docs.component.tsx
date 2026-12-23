// The string-shaped prose the workbench still renders itself: a scene's
// caption, a demo's paragraph, and a prop's doc line.
// Parsed by `markdown.ts` and drawn through the same components as a compiled
// document, so the two spellings cannot drift.

import { Box, type TextProps } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { blocks, segments } from './markdown';
import { MDX_COMPONENTS } from './mdx.component';
import { Prose } from './mdx-marks';

const {
  a: A,
  code: Code,
  h1: H1,
  h2: H2,
  li: Li,
  p: P,
  pre: Pre,
  strong: Strong,
  ul: Ul,
} = MDX_COMPONENTS;

// The inline marks, as the elements MDX would have emitted for them.
function marks(text: string): ReactNode[] {
  return segments(text).map((segment, at) => {
    // Order never changes for a given string: the index IS the identity.
    const key = `${at}-${segment.mark}`;
    if (segment.mark === 'bold') {
      return <Strong key={key}>{segment.text}</Strong>;
    }
    if (segment.mark === 'code') {
      return <Code key={key}>{segment.text}</Code>;
    }
    if (segment.mark === 'link') {
      return (
        <A key={key} href={segment.href}>
          {segment.text}
        </A>
      );
    }
    return segment.text;
  });
}

interface RichTextProps {
  children: string;
  variant?: TextProps['variant'];
  color?: TextProps['color'];
}

/** One line of prose with its inline marks: a demo's description, a prop's
 * documentation. Nested <Text> is React Native's own rich-text mechanism, so
 * this composes instead of parsing. */
function RichText({ children, variant = 'meta', color = 'textMuted' }: Readonly<RichTextProps>) {
  return (
    <Prose variant={variant} color={color}>
      {marks(children)}
    </Prose>
  );
}

/** A block of markdown written as a string. A one-line description parses as a
 * single paragraph, which is what keeps the inline `docs:` spelling working. */
function Markdown({ children }: Readonly<{ children: string }>) {
  return (
    <Box>
      {blocks(children).map((block, at) => {
        // The document order is fixed for a given string: the index IS the identity.
        const key = `${at}-${block.kind}`;
        if (block.kind === 'code') {
          return (
            <Pre key={key}>
              <Code>{block.code}</Code>
            </Pre>
          );
        }
        if (block.kind === 'heading') {
          const Heading = block.level === 1 ? H1 : H2;
          return <Heading key={key}>{marks(block.text)}</Heading>;
        }
        if (block.kind === 'list') {
          return (
            <Ul key={key}>
              {block.items.map((item) => (
                <Li key={item}>{marks(item)}</Li>
              ))}
            </Ul>
          );
        }
        return <P key={key}>{marks(block.text)}</P>;
      })}
    </Box>
  );
}

export { Markdown, RichText };
