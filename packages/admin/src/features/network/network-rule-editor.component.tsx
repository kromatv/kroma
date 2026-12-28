import type {
  DeclaredPurpose,
  NetworkView,
  Rule,
  RulesUpdate,
  RulesView,
} from '@kromatv/client/network';
import { SaveBar, useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, CardSkeleton, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { DefaultActionCard } from '#admin/features/network/network-default-action-card.component';
import { ReadFailed } from '#admin/shared/page/read-failed.component';
import { PresetMenu } from '#admin/features/network/network-preset-menu.component';
import type { PresetWords } from '#admin/features/network/network-presets';
import { RuleDialog } from '#admin/features/network/network-rule-dialog.component';
import { RuleTable } from '#admin/features/network/network-rule-table.component';
import {
  draftOf,
  EMPTY_DRAFT,
  freshRuleId,
  moveRule,
  placedRule,
  type RuleDraft,
} from '#admin/shared/network/network-rules';
import { useRulesDraft } from '#admin/features/network/network-rules-draft.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const RULES_POLL_MS = 60000;

interface Editing {
  index: number | null;
  id: string;
  draft: RuleDraft;
}

interface RulesHeaderProps {
  onPreset: (preset: PresetWords) => void;
  onAdd: () => void;
}

function RulesHeader({ onPreset, onAdd }: Readonly<RulesHeaderProps>) {
  const t = useT();
  const size = useBreakpoint() === 'base' ? 'sm' : 'md';
  return (
    <Row wrap gap={12} align="center">
      <Box flex minW={220} gap={3}>
        <Text variant="title">{t('network.rulesTitle')}</Text>
        <Text variant="meta" color="textDim">
          {t('network.rulesHint')}
        </Text>
      </Box>
      <Row gap={10} align="center">
        <PresetMenu onPick={onPreset} size={size} />
        <Button size={size} icon="plus" label={t('network.ruleAdd')} onPress={onAdd} />
      </Row>
    </Row>
  );
}

interface RulesListProps {
  update: RulesUpdate;
  networks: readonly NetworkView[];
  callerName: (caller: string) => string;
  onMove: (index: number, offset: -1 | 1) => void;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}

function RulesList({ update, ...table }: Readonly<RulesListProps>) {
  if (update.rules.length > 0) {
    return <RuleTable rules={update.rules} {...table} />;
  }
  return (
    <EmptyNote
      icon="list-check"
      title="network.rulesEmpty"
      hint={
        update.defaultAction === 'allow' ? 'network.rulesEmptyAllow' : 'network.rulesEmptyBlock'
      }
    />
  );
}

interface RuleEditingProps {
  editing: Editing | null;
  rules: readonly Rule[];
  purposes: readonly DeclaredPurpose[];
  networks: readonly NetworkView[];
  callerName: (caller: string) => string;
  onRules: (rules: readonly Rule[]) => void;
  onClose: () => void;
}

function RuleEditing({ editing, rules, onRules, onClose, ...dialog }: Readonly<RuleEditingProps>) {
  if (!editing) {
    return null;
  }
  return (
    <RuleDialog
      initial={editing.draft}
      id={editing.id}
      adding={editing.index === null}
      {...dialog}
      onDone={(rule) => {
        onRules(placedRule(rules, editing.index, rule));
        onClose();
      }}
      onCancel={onClose}
    />
  );
}

interface RulesFormProps {
  view: RulesView;
  reload: () => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
}

function RulesForm({ view, reload, onDirtyChange }: Readonly<RulesFormProps>) {
  const { client } = useAdminHost();
  const callerName = useCallerName();
  const { data: offered } = usePoll(
    ['admin', 'network', 'networks'],
    () => client.network.networks(),
    RULES_POLL_MS,
  );
  const networks = offered?.networks ?? [];
  const list = useRulesDraft(view, reload);
  const [editing, setEditing] = useState<Editing | null>(null);
  const { current, dirty } = list;

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const startEdit = (index: number) => {
    const rule = current.rules[index];
    if (rule) {
      setEditing({ index, id: rule.id, draft: draftOf(rule) });
    }
  };

  return (
    <Box gap={20}>
      <DefaultActionCard
        value={current.defaultAction}
        onChange={(defaultAction) => list.change({ ...current, defaultAction })}
      />
      <RulesHeader
        onPreset={(preset) => void list.pickPreset(preset)}
        onAdd={() =>
          setEditing({ index: null, id: freshRuleId(current.rules), draft: EMPTY_DRAFT })
        }
      />
      <RulesList
        update={current}
        networks={networks}
        callerName={callerName}
        onMove={(index, offset) => list.setRules(moveRule(current.rules, index, offset))}
        onEdit={startEdit}
        onRemove={(index) => void list.remove(index)}
      />
      <SaveBar
        changed={list.dirty}
        busy={list.busy}
        saved={list.saved}
        error={list.error}
        onSave={() => void list.save()}
        onCancel={list.discard}
      />
      <RuleEditing
        editing={editing}
        rules={current.rules}
        purposes={view.purposes}
        networks={networks}
        callerName={callerName}
        onRules={list.setRules}
        onClose={() => setEditing(null)}
      />
    </Box>
  );
}

export function RuleEditor({
  onDirtyChange,
}: Readonly<{ onDirtyChange: (dirty: boolean) => void }>) {
  const { client } = useAdminHost();
  const { data, failed, error, reload } = usePoll(
    ['admin', 'network', 'rules'],
    () => client.network.rules(),
    RULES_POLL_MS,
  );
  if (data) {
    return <RulesForm view={data} reload={reload} onDirtyChange={onDirtyChange} />;
  }
  return failed ? <ReadFailed error={error} /> : <CardSkeleton fields={4} />;
}
