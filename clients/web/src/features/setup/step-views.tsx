import type { ComponentType, ReactNode } from 'react';
import { BackupsStep } from '#web/features/setup/backups-step.component';
import { DoneStep } from '#web/features/setup/done-step.component';
import { LanguageStep } from '#web/features/setup/language-step.component';
import { MediaStep } from '#web/features/setup/media-step.component';
import { ModulesStep } from '#web/features/setup/modules-step.component';
import { OwnerStep } from '#web/features/setup/owner-step.component';
import { PeopleStep } from '#web/features/setup/people-step.component';
import { PrivacyStep } from '#web/features/setup/privacy-step.component';
import type { ScanFeed } from '#web/features/setup/scan-feed';
import type { SetupStart, SetupStep } from '#web/features/setup/setup-steps';
import { StartStep } from '#web/features/setup/start-step.component';

/** How the setup's import step moves on. */
export interface ImportMoves {
  onBack: () => void;
  onSkip: () => void;
  onContinue: () => void;
}

interface StepScene {
  feed: ScanFeed;
  importStep: ComponentType<ImportMoves>;
  start: SetupStart;
  onStart: (start: SetupStart) => void;
  next: () => void;
  back: () => void;
  leave: () => void;
}

/** The screen of each step. */
export const STEP_VIEWS: Record<SetupStep, (scene: StepScene) => ReactNode> = {
  language: ({ next }) => <LanguageStep onContinue={next} />,
  start: ({ start, onStart, next, back }) => (
    <StartStep start={start} onStart={onStart} onBack={back} onContinue={next} />
  ),
  owner: ({ next, back }) => <OwnerStep onBack={back} onCreated={next} />,
  import: ({ importStep: Step, next, back }) => (
    <Step onBack={back} onSkip={next} onContinue={next} />
  ),
  media: ({ feed, next, back }) => <MediaStep feed={feed} onBack={back} onContinue={next} />,
  modules: ({ next, back }) => <ModulesStep onBack={back} onContinue={next} />,
  people: ({ next, back }) => <PeopleStep onBack={back} onContinue={next} />,
  backups: ({ next, back }) => <BackupsStep onBack={back} onContinue={next} />,
  privacy: ({ next, back }) => <PrivacyStep onBack={back} onContinue={next} />,
  done: ({ leave }) => <DoneStep onOpen={leave} />,
};
