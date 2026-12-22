import type { SlotProps } from '@kromatv/module-sdk';
import type { TitleRulesView } from './judgement-schemas';
import { Notice } from './notice.component';
import { QualityGoalCard } from './quality-goal-card.component';
import type { QualityGoal } from './quality-target';
import type { RulesView } from './rules-schemas';
import { TitleProfilePicker } from './title-profile-picker.component';
import { UpgradeSearchButton } from './upgrade-search-button.component';
import { useTitleProfile } from './use-title-profile.hook';

interface TitleGoalProps {
  asked: Readonly<SlotProps['monitoring.detail']>;
  goal: QualityGoal;
  view: TitleRulesView;
  rules: RulesView | null;
  onChanged: () => Promise<void>;
}

/** What a title's profile asks of its files, and the two ways to act on it:
 *  another profile, or a search for better files. */
export function TitleGoal({ asked, goal, view, rules, onChanged }: Readonly<TitleGoalProps>) {
  const { busy, error, pick } = useTitleProfile({ ...asked, onChanged });
  return (
    <>
      <Notice tone="danger" text={error} />
      <QualityGoalCard
        goal={goal}
        files={view.files}
        picker={
          <TitleProfilePicker
            view={view}
            rules={rules}
            busy={busy}
            onPick={(profileId) => void pick(profileId)}
          />
        }
        action={<UpgradeSearchButton {...asked} files={view.files} />}
      />
    </>
  );
}
