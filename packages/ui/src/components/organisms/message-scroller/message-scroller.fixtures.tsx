import { useEffect, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Bubble } from '#ui/components/molecules/bubble';
import { Card } from '#ui/components/molecules/card';
import { EmptyState } from '#ui/components/molecules/empty-state';
import { Message } from '#ui/components/molecules/message';
import { Tooltip } from '#ui/components/molecules/tooltip';
import { Menu } from '#ui/components/organisms/menu';
import type { Line } from './chat-scripts.fixtures';
import { MessageScroller } from './message-scroller.component';

const THINKING_MS = 1000;

const WORD_MS = 30;

type Progress =
  | { kind: 'idle'; at: number }
  | { kind: 'thinking'; at: number }
  | { kind: 'streaming'; at: number; words: number };

function step(script: readonly Line[], progress: Progress): Progress {
  const line = script[progress.at];
  if (progress.kind === 'idle' || line === undefined) {
    return { kind: 'idle', at: progress.at };
  }
  if (progress.kind === 'thinking') {
    return { kind: 'streaming', at: progress.at, words: 1 };
  }
  const words = progress.words + 1;
  return words > line.text.split(' ').length
    ? { kind: 'idle', at: progress.at + 1 }
    : { ...progress, words };
}

function shown(script: readonly Line[], progress: Progress): Line[] {
  const done = script.slice(0, progress.at);
  const line = script[progress.at];
  if (progress.kind !== 'streaming' || line === undefined) {
    return done;
  }
  return [...done, { ...line, text: line.text.split(' ').slice(0, progress.words).join(' ') }];
}

function useScript(script: readonly Line[]) {
  const [progress, setProgress] = useState<Progress>({ kind: 'idle', at: 0 });
  useEffect(() => {
    if (progress.kind === 'idle') {
      return undefined;
    }
    const timer = setTimeout(
      () => setProgress((now) => step(script, now)),
      progress.kind === 'thinking' ? THINKING_MS : WORD_MS,
    );
    return () => clearTimeout(timer);
  }, [progress, script]);
  const next = script[progress.kind === 'idle' ? progress.at : progress.at + 1];
  return {
    lines: shown(script, progress),
    busy: progress.kind !== 'idle',
    queued: next?.role === 'user' ? next : undefined,
    send: () => setProgress({ kind: 'thinking', at: progress.at + 1 }),
    reset: () => setProgress({ kind: 'idle', at: 0 }),
  };
}

export function Turn({ line }: Readonly<{ line: Line }>) {
  if (line.role === 'user') {
    return (
      <Message.Root align="end">
        <Bubble.Root>{line.text}</Bubble.Root>
      </Message.Root>
    );
  }
  return (
    <Message.Root>
      <Bubble.Root variant="ghost">{line.text}</Bubble.Root>
    </Message.Root>
  );
}

interface HeadProps {
  title: string;
  subtitle: string;
  reset: string;
  disabled: boolean;
  onReset: () => void;
}

export function Head({ title, subtitle, reset, disabled, onReset }: Readonly<HeadProps>) {
  return (
    <Card.Header>
      <Card.Title>{title}</Card.Title>
      <Card.Subtitle>{subtitle}</Card.Subtitle>
      <Card.Actions>
        <Tooltip label="Reset">
          <IconButton
            icon="refresh"
            label={reset}
            variant="ghost"
            diameter={32}
            disabled={disabled}
            onPress={onReset}
          />
        </Tooltip>
      </Card.Actions>
    </Card.Header>
  );
}

export function Note({ children }: Readonly<{ children: string }>) {
  return (
    <Box align="center">
      <Text variant="meta" color="textDim">
        {children}
      </Text>
    </Box>
  );
}

function Attach() {
  return (
    <Menu.Root label="Add files" align="start">
      <Menu.Trigger icon="plus" variant="ghost" diameter={32} />
      <Menu.Item icon="paperclip">Add Photos & Files</Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="photo">Create Image</Menu.Item>
      <Menu.Item icon="telescope">Deep Research</Menu.Item>
      <Menu.Item icon="world">Web Search</Menu.Item>
    </Menu.Root>
  );
}

interface ComposerProps {
  queued: Line | undefined;
  busy: boolean;
  onSend: () => void;
}

function Composer({ queued, busy, onSend }: Readonly<ComposerProps>) {
  return (
    <Box flex gap={8} p={12} radius="lg" border="border">
      <Box minH={44}>
        <Text lines={2} color={queued === undefined || busy ? 'textMuted' : 'text'}>
          {queued?.text ?? 'No messages queued. Reset the conversation.'}
        </Text>
      </Box>
      <Box row justify="space-between" align="center">
        <Attach />
        <IconButton
          icon="arrow-up"
          label="Send"
          variant="primary"
          diameter={32}
          disabled={queued === undefined || busy}
          onPress={onSend}
        />
      </Box>
    </Box>
  );
}

interface TranscriptProps {
  lines: readonly Line[];
  busy: boolean;
  autoScroll: boolean;
  empty: { title: string; hint: string };
}

function Transcript({ lines, busy, autoScroll, empty }: Readonly<TranscriptProps>) {
  if (lines.length === 0) {
    return (
      <EmptyState.Root icon="message-circle" layout="fill">
        <EmptyState.Title>{empty.title}</EmptyState.Title>
        <EmptyState.Hint>{empty.hint}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return (
    <MessageScroller.Root autoScroll={autoScroll} busy={busy}>
      {lines.map((line) => (
        <MessageScroller.Item key={line.id} id={line.id}>
          <Turn line={line} />
        </MessageScroller.Item>
      ))}
      <MessageScroller.Jump />
    </MessageScroller.Root>
  );
}

interface ChatProps {
  title: string;
  subtitle: string;
  script: readonly Line[];
  empty: { title: string; hint: string };
  note: string;
  autoScroll?: boolean;
}

export function Chat({
  title,
  subtitle,
  script,
  empty,
  note,
  autoScroll = false,
}: Readonly<ChatProps>) {
  const chat = useScript(script);
  return (
    <Box gap={12}>
      <Card.Root h={560} spacing={16}>
        <Head
          title={title}
          subtitle={subtitle}
          reset="Reset conversation"
          disabled={chat.busy}
          onReset={chat.reset}
        />
        <Box flex minH={0}>
          <Transcript lines={chat.lines} busy={chat.busy} autoScroll={autoScroll} empty={empty} />
        </Box>
        <Card.Footer>
          <Composer queued={chat.queued} busy={chat.busy} onSend={chat.send} />
        </Card.Footer>
      </Card.Root>
      <Note>{note}</Note>
    </Box>
  );
}
