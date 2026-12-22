import { Column } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { useMemo, useState } from 'react';
import { EditorToolbar } from '#site/components/editor-toolbar.component';
import { MessageCard } from '#site/components/message-card.component';
import { NothingListed } from '#site/components/nothing-listed.component';
import { TranslatorNotes } from '#site/components/translator-notes.component';
import { counted } from '#site/lib/counted';
import { groupRows, holdsKey, type MessageGroup, sharedNotes } from '#site/lib/row-filter';
import { type CardContext, useCardContext } from '#site/lib/use-card-context.hook';
import { EditorFields, type FieldActions, useEditorKeys } from '#site/lib/use-editor-keys.hook';
import { useMessageList } from '#site/lib/use-message-list.hook';
import type { NamespaceView } from '#site/lib/views';

const WORDS = {
  noMatch: 'No message matches',
  empty: 'Nothing left here',
  showAll: 'Show every message',
};

function Cards({
  groups,
  context,
}: Readonly<{ groups: readonly MessageGroup[]; context: CardContext }>) {
  return groups.map((group) => (
    <MessageCard
      key={holdsKey(group, context.linked) ? `${group.key}#${context.linked}` : group.key}
      group={group}
      context={context}
    />
  ));
}

/** Every message of a section: the notes they share, the search and the filters, then a card for each one listed. */
export function MessageList({ view }: Readonly<{ view: NamespaceView }>) {
  const groups = useMemo(() => groupRows(view.rows), [view.rows]);
  const shared = useMemo(() => sharedNotes(groups), [groups]);
  const [fields] = useState<FieldActions>(() => new Map());
  const context = useCardContext(view, shared);
  const { list, shown, narrowed, reset } = useMessageList(groups, context.linked);
  useEditorKeys(fields);
  return (
    <EditorFields.Provider value={fields}>
      <Column gap={12}>
        <TranslatorNotes notes={shared} />
        <EditorToolbar list={list} editable={context.editable} />
        {narrowed ? (
          <Text variant="meta" color="textDim">
            {`Showing ${shown.length} of ${counted(groups.length, 'message')}`}
          </Text>
        ) : null}
        {shown.length === 0 ? (
          <NothingListed query={list.query} words={WORDS} onShowAll={reset} />
        ) : null}
        <Cards groups={shown} context={context} />
      </Column>
    </EditorFields.Provider>
  );
}
