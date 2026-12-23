import {
  Box,
  CodeBlock,
  CopyButton,
  Focusable,
  Icon,
  styles,
  sv,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { RULE_TOP } from '../chrome';
import type { WorkbenchLayout } from '../layout';

interface CodeBarProps {
  code: string;
  defaultOpen: boolean;
  layout: WorkbenchLayout;
}

/** The drawer under the stage that holds the code of the view on it. */
function CodeBar({ code, defaultOpen, layout }: Readonly<CodeBarProps>) {
  const s = useStyles(sDefinition);
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Box style={[RULE_TOP, s.codeBar]}>
      <Focusable
        label={open ? 'Hide code' : 'Show code'}
        ring={false}
        onPress={() => setOpen((prev) => !prev)}
        sv={codeToggle}
        style={{ paddingHorizontal: layout.gutter }}
      >
        <Box row align="center" gap={8}>
          <Text variant="overline" color={open ? 'accent' : 'textDim'}>
            Code
          </Text>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={14} color="textDim" />
        </Box>
      </Focusable>
      {open ? <Sample code={code} layout={layout} /> : null}
    </Box>
  );
}

function Sample({ code, layout }: Readonly<Omit<CodeBarProps, 'defaultOpen'>>) {
  const trimmed = code.trim();
  return (
    <Box px={layout.gutter} pb={18}>
      <CodeBlock.Root>
        <CodeBlock.Actions>
          <CopyButton value={trimmed} iconOnly label="Copy the code" />
        </CodeBlock.Actions>
        <CodeBlock.Panel
          language="tsx"
          lineNumbers={trimmed.includes('\n')}
          maxHeight={layout.mode === 'compact' ? 180 : 260}
        >
          {code}
        </CodeBlock.Panel>
      </CodeBlock.Root>
    </Box>
  );
}

const sDefinition = styles({ codeBar: { maxH: 320 } });
const codeToggle = sv({ base: { py: 12, _focus: { bg: 'white/6' } } });

export { CodeBar };
