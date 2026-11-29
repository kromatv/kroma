import { useEffect, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import type { ColorValue } from '#ui/core';
import { Dialog } from '#ui/components/organisms/dialog';
import { Drawer } from '#ui/components/organisms/drawer';
import { Trace } from './trace.component';
import {
  CI_ERROR,
  CI_REASONING,
  CI_SOURCES,
  COMMIT_FILES,
  DEPLOY_REASONING,
  EXPLORED,
  RESULTS,
} from './trace.fixture';

interface Link {
  title: string;
  href: string;
}

export function Output({
  children,
  failed = false,
}: Readonly<{ children: string; failed?: boolean }>) {
  return (
    <Box dir="ltr" bg="surface3" radius="sm" px={10} py={8}>
      <Text variant="meta" font="mono" color={failed ? 'danger' : 'text'}>
        {children}
      </Text>
    </Box>
  );
}

export function Question({ children }: Readonly<{ children: string }>) {
  return (
    <Box self="flex-end" maxW="80%" bg="surface3" radius="lg" px={12} py={8}>
      <Text>{children}</Text>
    </Box>
  );
}

export function Links({ links }: Readonly<{ links: readonly Link[] }>) {
  return (
    <Trace.Root>
      {links.map((link) => (
        <Trace.Item key={link.href} href={link.href}>
          <Trace.Media name="world" />
          <Trace.Title>{link.title}</Trace.Title>
          <Trace.Trailing name="arrow-up-right" />
        </Trace.Item>
      ))}
    </Trace.Root>
  );
}

interface CommandProps {
  command: string;
  output: string;
  failed?: boolean;
  defaultOpen?: boolean;
}

function Command({ command, output, failed = false, defaultOpen }: Readonly<CommandProps>) {
  return (
    <Trace.Item tone={failed ? 'error' : 'done'} defaultOpen={defaultOpen}>
      <Trace.Media name={failed ? 'alert-circle' : 'circle-check'} />
      <Trace.Title>{failed ? `Failed to run ${command}` : `Ran ${command}`}</Trace.Title>
      <Trace.Panel>
        <Output failed={failed}>{output}</Output>
      </Trace.Panel>
    </Trace.Item>
  );
}

function Sources({ links }: Readonly<{ links: readonly Link[] }>) {
  return (
    <Trace.Item>
      <Trace.Media name="world" />
      <Trace.Title>{`Used ${links.length} sources`}</Trace.Title>
      <Trace.Panel>
        <Links links={links} />
      </Trace.Panel>
    </Trace.Item>
  );
}

export function CiTurn() {
  return (
    <Box gap={16}>
      <Question>Why does pnpm install fail in CI?</Question>
      <Trace.Root>
        <Trace.Item>
          <Trace.Media name="circle-check" />
          <Trace.Title>Thought for 5s</Trace.Title>
          <Trace.Panel>{CI_REASONING}</Trace.Panel>
        </Trace.Item>
        <Command command="pnpm --version" output="10.18.0" />
        <Command
          command="git diff --stat HEAD~1 -- package.json pnpm-lock.yaml"
          output={' package.json | 2 +-\n 1 file changed, 1 insertion(+), 1 deletion(-)'}
        />
        <Command command="pnpm install --frozen-lockfile" output={CI_ERROR} failed defaultOpen />
        <Sources links={CI_SOURCES} />
      </Trace.Root>
      <Text>
        The last commit bumped a version in package.json without updating pnpm-lock.yaml, so the
        frozen install fails. Run pnpm install locally and commit the lockfile.
      </Text>
    </Box>
  );
}

export function OpenState() {
  const [open, setOpen] = useState(false);
  return (
    <Box gap={16}>
      <Trace.Root>
        <Trace.Item defaultOpen>
          <Trace.Media name="terminal" />
          <Trace.Title>Ran node --version</Trace.Title>
          <Trace.Panel>
            <Output>{'$ node --version\nv24.18.0'}</Output>
          </Trace.Panel>
        </Trace.Item>
        <Trace.Item open={open} onOpenChange={setOpen}>
          <Trace.Media name="terminal" />
          <Trace.Title>Ran pnpm --version</Trace.Title>
          <Trace.Panel>
            <Output>{'$ pnpm --version\n10.33.4'}</Output>
          </Trace.Panel>
        </Trace.Item>
      </Trace.Root>
      <Shown open={open} onPress={() => setOpen(!open)} />
    </Box>
  );
}

function Shown({ open, onPress }: Readonly<{ open: boolean; onPress: () => void }>) {
  return (
    <Box row>
      <Button
        variant="outline"
        size="sm"
        label={`${open ? 'Hide' : 'Show'} the pnpm output`}
        onPress={onPress}
      />
    </Box>
  );
}

export function SearchDialog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Trace.Root>
        <Trace.Item onPress={() => setOpen(true)}>
          <Trace.Media name="world" />
          <Trace.Title>Searched the web for cache keys</Trace.Title>
          <Trace.Trailing name="chevron-right" />
        </Trace.Item>
      </Trace.Root>
      <Dialog.Root
        open={open}
        onClose={() => setOpen(false)}
        title="Searched the web for cache keys"
        description="Three results were used in the response."
      >
        <Links links={RESULTS} />
      </Dialog.Root>
    </>
  );
}

export function ExploredSheet() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Trace.Root>
        <Trace.Item onPress={() => setOpen(true)}>
          <Trace.Media name="folder-search" />
          <Trace.Title>Explored 4 files</Trace.Title>
          <Trace.Trailing name="chevron-right" />
        </Trace.Item>
      </Trace.Root>
      <Drawer.Root open={open} onClose={() => setOpen(false)} title="Explored 4 files" side="end">
        <Box gap={8}>
          <Text color="textMuted">Files read while preparing the response.</Text>
          {EXPLORED.map((path) => (
            <Text key={path} variant="meta" font="mono">
              {path}
            </Text>
          ))}
        </Box>
      </Drawer.Root>
    </>
  );
}

type CommitFile = (typeof COMMIT_FILES)[number];

function inkOf(line: string): ColorValue {
  if (line.startsWith('@@')) {
    return 'textDim';
  }
  if (line.startsWith('+')) {
    return 'success';
  }
  return line.startsWith('-') ? 'danger' : 'textMuted';
}

function Diff({ file }: Readonly<{ file: CommitFile }>) {
  return (
    <Box gap={12}>
      <Text color="textMuted">{`${file.additions} additions, ${file.deletions} deletions`}</Text>
      <Box dir="ltr" bg="surface3" radius="sm" p={12}>
        {file.diff.map((line) => (
          <Text key={line} variant="meta" font="mono" color={inkOf(line)}>
            {line}
          </Text>
        ))}
      </Box>
    </Box>
  );
}

function Changed({ onOpen }: Readonly<{ onOpen: (path: string) => void }>) {
  return (
    <Trace.Root>
      {COMMIT_FILES.map((each) => (
        <Trace.Item key={each.path} onPress={() => onOpen(each.path)}>
          <Trace.Media name={each.added ? 'file-plus' : 'file-pencil'} />
          <Trace.Title>{`${each.added ? 'Added' : 'Edited'} ${each.path}`}</Trace.Title>
          <Trace.Detail>{`+${each.additions} −${each.deletions}`}</Trace.Detail>
          <Trace.Trailing name="chevron-right" />
        </Trace.Item>
      ))}
    </Trace.Root>
  );
}

export function Commit() {
  const [shown, setShown] = useState<string | null>(null);
  const file = COMMIT_FILES.find((each) => each.path === shown);
  return (
    <>
      <Trace.Root>
        <Trace.Item defaultOpen>
          <Trace.Media name="git-commit" />
          <Trace.Title>Committed a1b2c3: Fix the login redirect</Trace.Title>
          <Trace.Panel>
            <Changed onOpen={setShown} />
          </Trace.Panel>
        </Trace.Item>
      </Trace.Root>
      <Drawer.Root
        open={file !== undefined}
        onClose={() => setShown(null)}
        title={file?.path ?? ''}
        side="end"
      >
        {file ? <Diff file={file} /> : null}
      </Drawer.Root>
    </>
  );
}

type Phase = 'idle' | 'thinking' | 'answered';

const THINKING_MS = 2400;

function Thinking({ running }: Readonly<{ running: boolean }>) {
  const [open, setOpen] = useState<boolean>();
  return (
    <Trace.Root>
      <Trace.Item tone={running ? 'running' : 'done'} open={open ?? running} onOpenChange={setOpen}>
        <Trace.Media name="brain" />
        <Trace.Title>{running ? 'Thinking' : 'Thought'}</Trace.Title>
        <Trace.Panel>{DEPLOY_REASONING}</Trace.Panel>
      </Trace.Item>
    </Trace.Root>
  );
}

export function Reasoning() {
  const [phase, setPhase] = useState<Phase>('idle');
  useEffect(() => {
    if (phase !== 'thinking') {
      return undefined;
    }
    const done = setTimeout(() => setPhase('answered'), THINKING_MS);
    return () => clearTimeout(done);
  }, [phase]);
  return (
    <Box gap={16} minH={288}>
      {phase === 'idle' ? null : <Question>Why is the checkout deploy so slow?</Question>}
      {phase === 'idle' ? null : <Thinking running={phase === 'thinking'} />}
      {phase === 'answered' ? <Reply /> : null}
      <Box row mt="auto">
        <Button
          variant="outline"
          size="sm"
          disabled={phase === 'thinking'}
          label={phase === 'answered' ? 'Reset' : 'Send message'}
          onPress={() => setPhase(phase === 'answered' ? 'idle' : 'thinking')}
        />
      </Box>
    </Box>
  );
}

function Reply() {
  return (
    <Text>
      Image optimization is the bottleneck. Key its cache on the lockfile and the image directory
      instead of the commit hash.
    </Text>
  );
}
