import { useT } from '@kromatv/module-sdk';
import { Box, Row, Select, Text, styles } from '@kromatv/ui/kit';
import type { TitleRulesView } from './judgement-schemas';
import { NOT_LISTED } from './not-listed';
import type { RulesView } from './rules-schemas';

interface TitleProfilePickerProps {
  view: TitleRulesView;
  rules: RulesView | null;
  busy: boolean;
  onPick: (profileId: string | null) => void;
}

const s = styles({
  row: { gap: 10, align: 'center', w: '100%', '@md': { w: 'auto' } },
  picker: { grow: 1, w: 'auto', '@md': { grow: 0, w: 240 } },
});

export function TitleProfilePicker(props: Readonly<TitleProfilePickerProps>) {
  const { view, rules, busy, onPick } = props;
  const t = useT();
  return (
    <Row style={s.row}>
      <Text variant="meta" color="textMuted" shrink={0}>
        {t('acq.colProfile')}
      </Text>
      <Box style={s.picker}>
        <Select.Root
          label={t('acq.colProfile')}
          value={view.customProfile ? view.profileId : NOT_LISTED}
          disabled={rules === null || busy}
          onValueChange={(next) => onPick(next === NOT_LISTED ? null : next)}
        >
          <Select.Trigger size="sm" block />
          <Select.Item
            value={NOT_LISTED}
            label={t('acq.profileFollowsDefault')}
            note={defaultName(rules)}
          />
          {rules?.profiles.map((profile) => (
            <Select.Item key={profile.id} value={profile.id} label={profile.name} />
          ))}
        </Select.Root>
      </Box>
    </Row>
  );
}

function defaultName(rules: RulesView | null): string {
  const found = rules?.profiles.find((profile) => profile.id === rules.defaultProfile);
  return found?.name ?? '';
}
