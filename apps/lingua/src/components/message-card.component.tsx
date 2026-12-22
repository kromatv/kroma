import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { Fragment, useState } from 'react';
import { MessageForm } from '#site/components/message-form.component';
import { MessageStatus } from '#site/components/message-status.component';
import { TranslatorNotes } from '#site/components/translator-notes.component';
import {
  isPlural,
  type MessageGroup,
  needsConfirm,
  ownNotes,
  statusOf,
} from '#site/lib/row-filter';
import type { CardContext } from '#site/lib/use-card-context.hook';

interface CardProps {
  group: MessageGroup;
  context: CardContext;
}

function Confirm({ group, context }: Readonly<CardProps>) {
  if (!context.editable || !needsConfirm(group)) {
    return null;
  }
  return (
    <Box ms="auto">
      <Button
        variant="ghost"
        size="sm"
        icon="check"
        label="Confirm"
        loading={context.confirm.busy}
        onPress={() => context.confirm.run(group.key)}
      />
    </Box>
  );
}

function Heading({ group, context }: Readonly<CardProps>) {
  return (
    <Row gap={8} wrap align="center">
      <Box shrink={1} minW={0}>
        <Text variant="meta" font="mono" color="textDim" lines={1} selectable>
          {group.key}
        </Text>
      </Box>
      {isPlural(group) ? (
        <Box>
          <Badge tone="neutral">Plural</Badge>
        </Box>
      ) : null}
      <MessageStatus status={statusOf(group)} />
      <Confirm group={group} context={context} />
    </Row>
  );
}

function Forms({
  group,
  context,
  onFocusChange,
}: Readonly<CardProps & { onFocusChange: (focused: boolean) => void }>) {
  const { target, editable } = context;
  return group.rows.map((row, at) => (
    <Fragment key={row.key}>
      {at > 0 ? <Divider /> : null}
      <MessageForm
        form={{ row, target, editable, linked: row.key === context.linked, onFocusChange }}
      />
    </Fragment>
  ));
}

/**
 * One message in the editor: its key and where it stands, its own notes for
 * translators, then a form per plural form, its border lit while one of them
 * is being typed in.
 */
export function MessageCard({ group, context }: Readonly<CardProps>) {
  const [focused, setFocused] = useState(false);
  return (
    <Box
      bg="surface1"
      border={focused ? 'accent/60' : 'border'}
      radius="lg"
      px={16}
      py={12}
      gap={10}
    >
      <Heading group={group} context={context} />
      <TranslatorNotes notes={ownNotes(group, context.shared)} />
      <Forms group={group} context={context} onFocusChange={setFocused} />
    </Box>
  );
}
