import { useT } from '@kromatv/module-sdk';
import { Box } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { Notice } from './notice.component';
import { ProfileFormats } from './profile-formats.component';
import { ProfileRules } from './profile-rules.component';
import { ProfileTiers } from './profile-tiers.component';
import { RuleDialog, RuleName } from './rule-dialog.component';
import type { CustomFormat, QualityProfile } from './rules-schemas';
import { Segments } from './segments.component';
import { useProfileForm } from './use-profile-form.hook';

const TABS = ['qualities', 'formats', 'rules'] as const;
type ProfileTab = (typeof TABS)[number];

const TAB_LABEL: Record<ProfileTab, string> = {
  qualities: 'acq.profileQualities',
  formats: 'acq.tabFormats',
  rules: 'acq.profileRules',
};

interface PanelProps {
  profile: QualityProfile;
  formats: readonly CustomFormat[];
  onChange: (next: QualityProfile) => void;
}

const PANELS: Record<ProfileTab, (props: Readonly<PanelProps>) => ReactNode> = {
  qualities: ProfileTiers,
  formats: ProfileFormats,
  rules: ProfileRules,
};

interface ProfileEditorProps {
  profile: QualityProfile;
  formats: readonly CustomFormat[];
  isNew?: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function ProfileEditor(props: Readonly<ProfileEditorProps>) {
  const { profile, formats, isNew, onClose, onSaved } = props;
  const t = useT();
  const { draft, setDraft, ...form } = useProfileForm(profile, { onSaved, onClose });
  const [tab, setTab] = useState<ProfileTab>('qualities');
  const Panel = PANELS[tab];
  return (
    <RuleDialog
      title={t(isNew ? 'acq.profileNewTitle' : 'acq.profileEdit')}
      hint={t('acq.profileEditHint')}
      tabs={<ProfileTabs tab={tab} onPick={setTab} />}
      ready={form.ready}
      busy={form.busy}
      onClose={onClose}
      onSave={form.save}
    >
      <Box gap={20}>
        <Notice tone="danger" text={form.error} />
        <RuleName
          label={t('acq.profileName')}
          value={draft.name}
          onChange={(next) => setDraft((was) => ({ ...was, name: next }))}
        />
        <Panel profile={draft} formats={formats} onChange={setDraft} />
      </Box>
    </RuleDialog>
  );
}

function ProfileTabs({
  tab,
  onPick,
}: Readonly<{ tab: ProfileTab; onPick: (next: ProfileTab) => void }>) {
  const t = useT();
  return (
    <Segments
      label={t('acq.profileSections')}
      options={TABS}
      value={tab}
      labelOf={(one) => t(TAB_LABEL[one])}
      size="sm"
      stretch
      onPick={onPick}
    />
  );
}
