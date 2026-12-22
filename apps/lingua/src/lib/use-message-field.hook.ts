import { useContext, useEffect } from 'react';
import { fieldOf, focusField } from '#site/lib/field-dom';
import { fieldIssues } from '#site/lib/field-issues';
import { nextMissing, variablesOf } from '#site/lib/placeables';
import { EditorFields } from '#site/lib/use-editor-keys.hook';
import { useFieldInsert } from '#site/lib/use-field-insert.hook';
import { type MessageTarget, useMessageSave } from '#site/lib/use-message-save.hook';
import type { RowView } from '#site/lib/views';

/** What a form of a message is about: the row, where it saves, whether the viewer may edit it, whether a link named it, and who to tell when its field takes or leaves the focus. */
export interface FormProps {
  row: RowView;
  target: MessageTarget;
  editable: boolean;
  linked: boolean;
  onFocusChange: (focused: boolean) => void;
}

function useInsertKey(key: string, insertMissing: () => void): void {
  const fields = useContext(EditorFields);
  useEffect(() => {
    fields.set(key, insertMissing);
    return () => {
      fields.delete(key);
    };
  });
}

function useLinkedFocus({ row, linked }: FormProps): void {
  useEffect(() => {
    const field = linked ? fieldOf(row.key) : null;
    if (field) {
      focusField(field);
    }
  }, [row.key, linked]);
}

/**
 * The text of one form of a message as it is typed: what it holds and what is
 * wrong with it, where each placeholder of the source stands in it, `insert`
 * to put one at the caret, and what the field does on focus and on leaving,
 * which saves it. The editor's insert key and a link to the message reach it too.
 */
export function useMessageField(form: FormProps) {
  const { row, target, onFocusChange } = form;
  const message = useMessageSave(row, target);
  const { insert, remember } = useFieldInsert(row.key, message.value, message.setValue);
  const variables = variablesOf(row.source, message.value, { plural: row.plural !== null });
  const missing = nextMissing(variables);
  useInsertKey(row.key, () => {
    if (missing) {
      insert(missing.value);
    }
  });
  useLinkedFocus(form);
  return {
    value: message.value,
    status: message.status,
    issues: fieldIssues(variables, message.issues),
    variables,
    insert,
    entry: {
      invalid: message.issues.some((issue) => issue.level === 'error'),
      onValueChange: message.setValue,
      onFocus: () => onFocusChange(true),
      onBlur: () => {
        remember();
        onFocusChange(false);
        void message.commit();
      },
    },
  };
}
