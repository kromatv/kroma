import { useState } from 'react';
import { Button } from '#ui/components/atoms/button';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Toggle } from '#ui/components/atoms/toggle';
import { CopyButton } from '#ui/components/molecules/copy-button';
import {
  CodeBlock,
  type CodeBlockSize,
  type CodeBlockTone,
  type CodeLineVariant,
} from './code-block.component';

export const noop = () => {};

export const ROUTE = `import { streamText } from "ai"

export async function POST(request: Request) {
  const { messages } = await request.json()

  const result = streamText({
    model: "acme/chat-large",
    system: "You are a helpful assistant. Answer in one short paragraph.",
    messages,
  })

  return result.toUIMessageStreamResponse()
}`;

interface RouteLine {
  id: string;
  text: string;
  variant: CodeLineVariant;
}

const ROUTE_LINES = ROUTE.split('\n').map((text, at): RouteLine => ({
  id: `route-${at}`,
  text,
  variant: at >= 5 && at <= 9 ? 'highlighted' : 'default',
}));

export const BUILD = `$ pnpm build
> next build

 ✓ Compiled successfully in 4.2s
 ✓ Generating static pages (12/12)

Route (app)                Size  First Load JS
┌ ○ /                    1.9 kB         112 kB
├ ○ /_not-found           993 B         103 kB
└ ƒ /api/chat             141 B         102 kB`;

export const ADD = 'pnpm add ai @ai-sdk/react zod';

export const ADDED = `$ ${ADD}
Packages: +14
Progress: resolved 412, reused 398, downloaded 14, added 14, done
Done in 2.8s using pnpm v10.18.0`;

export const DEPENDENCIES = `$ pnpm add ai @ai-sdk/react zod
Progress: resolved 412, reused 398, downloaded 14, added 14, done
dependencies:
+ @ai-sdk/react 3.0.12
+ ai 6.0.12
+ zod 4.1.12
Done in 2.8s using pnpm v10.18.0`;

export const INSTALLED = `$ pnpm add ai @ai-sdk/react zod
Progress: resolved 412, reused 398, downloaded 14, added 14, done
Done in 2.8s using pnpm v10.18.0`;

export const LINT = `$ pnpm lint
apps/web/components/message-list.tsx
  18:22  error  'messages' is possibly 'undefined'. Add a guard before calling map  @typescript-eslint/no-unsafe-call
  42:7   warning  React Hook React.useEffect has a missing dependency: 'scrollToBottom'  react-hooks/exhaustive-deps

2 problems (1 error, 1 warning)`;

export const PACKAGE = `{
  "name": "chat",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build"
  }
}`;

export const DASHBOARD = `  if (!session) {
    redirect("/login")
  }

  const projects = await db.project.findMany({
    where: { ownerId: session.user.id },
    orderBy: { updatedAt: "desc" },
  })

  return <ProjectList projects={projects} />
}`;

export const TOO_LARGE = `Error: The model "acme/chat-large" returned an error: Request too large. The prompt is 212,431 tokens and the context window is 200,000 tokens. Remove some messages or summarize the conversation and try again.`;

export const CONFIG = `export {
  experimental: {
    reactCompiler: true,
    viewTransition: true,
  },
  images: {
    remotePatterns: [{ hostname: "avatars.githubusercontent.com" }],
  },
}`;

export const HIGHLIGHTED = [2, 3];

export const PATCH = ` export function Greeting({ name }: { name: string }) {
-  return <p>Hello, {name}</p>
+  return <p className="text-sm text-muted-foreground">
+    Hello, {name}!
+  </p>
 }`;

export function diffVariant(line: string): CodeLineVariant {
  if (line.startsWith('+')) {
    return 'added';
  }
  if (line.startsWith('-')) {
    return 'removed';
  }
  return 'default';
}

export const LOGS = Array.from(
  { length: 40 },
  (_, index) =>
    `[${String(index + 1).padStart(2, '0')}] GET /api/chat 200 in ${12 + ((index * 7) % 40)}ms`,
).join('\n');

export const CHAT = `"use client"

import * as React from "react"
import { useChat } from "@ai-sdk/react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function Chat() {
  const [input, setInput] = React.useState("")
  const { messages, sendMessage, status } = useChat()

  return (
    <div className="flex flex-col gap-4">
      {messages.map((message) => (
        <div key={message.id}>
          {message.parts.map((part, index) =>
            part.type === "text" ? <p key={index}>{part.text}</p> : null
          )}
        </div>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          sendMessage({ text: input })
          setInput("")
        }}
      >
        <Input value={input} onChange={(event) => setInput(event.target.value)} />
        <Button disabled={status !== "ready"}>Send</Button>
      </form>
    </div>
  )
}`;

export const TYPE_ERROR = `TypeError: Cannot read properties of undefined (reading 'map')
    at MessageList (components/message-list.tsx:18:22)
    at renderWithHooks (react-dom.development.js:16305:18)`;

export const FILES = [
  {
    id: 'route',
    title: 'app/api/chat/route.ts',
    code: `import { streamText } from "ai"

export async function POST(request: Request) {
  const { messages } = await request.json()
  const result = streamText({ model: "acme/chat-large", messages })

  return result.toUIMessageStreamResponse()
}`,
  },
  {
    id: 'chat',
    title: 'components/chat.tsx',
    code: `"use client"

import { useChat } from "@ai-sdk/react"

export function Chat() {
  const { messages } = useChat()

  return <MessageList messages={messages} />
}`,
  },
  { id: 'env', title: '.env.local', code: 'AI_GATEWAY_API_KEY=your-api-key' },
];

export function fileName(path: string): string {
  return path.split('/').at(-1) ?? path;
}

function WrapToggle({
  wrap,
  onWrap,
}: Readonly<{ wrap: boolean; onWrap: (next: boolean) => void }>) {
  return (
    <Toggle icon="text-wrap" label="Wrap lines" size="sm" pressed={wrap} onPressedChange={onWrap} />
  );
}

function Download() {
  return (
    <IconButton
      variant="ghost"
      diameter={30}
      glyph={16}
      icon="download"
      label="Download"
      onPress={noop}
    />
  );
}

export function CodeBlockDemo({
  size,
  tone,
}: Readonly<{ size?: CodeBlockSize; tone?: CodeBlockTone }>) {
  const [wrap, setWrap] = useState(false);
  return (
    <CodeBlock.Root size={size} tone={tone}>
      <CodeBlock.Header>
        <CodeBlock.Title icon="file-code">app/api/chat/route.ts</CodeBlock.Title>
        <CodeBlock.Actions>
          <WrapToggle wrap={wrap} onWrap={setWrap} />
          <Download />
          <CopyButton value={ROUTE} iconOnly label="Copy" />
        </CodeBlock.Actions>
      </CodeBlock.Header>
      <CodeBlock.Panel language="tsx" wrap={wrap} lineNumbers>
        {ROUTE_LINES.map((line) => (
          <CodeBlock.Line key={line.id} variant={line.variant}>
            {line.text}
          </CodeBlock.Line>
        ))}
      </CodeBlock.Panel>
    </CodeBlock.Root>
  );
}

export function ActionsExample() {
  const [wrap, setWrap] = useState(true);
  return (
    <CodeBlock.Root>
      <CodeBlock.Header>
        <CodeBlock.Title icon="terminal-2">Terminal</CodeBlock.Title>
        <CodeBlock.Actions>
          <WrapToggle wrap={wrap} onWrap={setWrap} />
          <Download />
          <CopyButton value={LINT} iconOnly label="Copy" />
        </CodeBlock.Actions>
      </CodeBlock.Header>
      <CodeBlock.Panel wrap={wrap}>{LINT}</CodeBlock.Panel>
    </CodeBlock.Root>
  );
}

export function ShowMore({ expandedHeight }: Readonly<{ expandedHeight?: number }>) {
  const [expanded, setExpanded] = useState(false);
  return (
    <CodeBlock.Root>
      <CodeBlock.Header>
        <CodeBlock.Title>components/chat.tsx</CodeBlock.Title>
        <CodeBlock.Actions>
          <CopyButton value={CHAT} iconOnly label="Copy" />
        </CodeBlock.Actions>
      </CodeBlock.Header>
      <CodeBlock.Panel language="tsx" lineNumbers maxHeight={expanded ? expandedHeight : 256}>
        {CHAT}
      </CodeBlock.Panel>
      <CodeBlock.Footer>
        <Button
          variant="ghost"
          size="sm"
          icon={expanded ? 'chevron-up' : 'chevron-down'}
          label={expanded ? 'Show less' : 'Show more'}
          expanded={expanded}
          onPress={() => setExpanded(!expanded)}
        />
      </CodeBlock.Footer>
    </CodeBlock.Root>
  );
}
