import { type Asked, options } from './questionnaire.fixture';

export const WORKFLOW: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'What may the agent change?',
    subtitle: 'The host stores the active checkpoint while Questionnaire navigates.',
    choices: options({
      component: 'Only the target component',
      tests: 'Component and related tests',
      feature: 'The complete feature area',
    }),
  },
  {
    name: 'checks',
    required: true,
    title: 'Which verification level should it use?',
    choices: options({
      targeted: 'Targeted tests',
      package: 'Package tests and typecheck',
      full: 'Full workspace verification',
    }),
  },
  {
    name: 'output',
    required: true,
    title: 'What should the agent return when finished?',
    choices: options({
      summary: 'Concise summary',
      diff: 'Summary with changed files',
      handoff: 'Detailed implementation handoff',
    }),
  },
];

export const CHECKPOINTS: Readonly<Record<string, string>> = {
  scope: 'Change scope',
  checks: 'Verification',
  output: 'Final output',
};

export const MIGRATION: readonly Asked[] = [
  {
    name: 'change',
    required: true,
    title: 'What kind of migration is this?',
    subtitle: 'This answer was saved during the previous session.',
    choices: options({ incremental: 'Incremental migration', cutover: 'Single cutover' }),
  },
  {
    name: 'verification',
    required: true,
    multiple: true,
    title: 'How should the migration be verified?',
    subtitle: 'These checks were selected during the previous session.',
    choices: options({
      tests: 'Run migration tests',
      typecheck: 'Run the typecheck',
      manual: 'Perform a manual smoke test',
    }),
  },
  {
    name: 'notes',
    title: 'Anything else the agent should remember?',
    subtitle: 'This note was saved with the draft.',
    input: { label: 'Saved migration note' },
  },
];

export const SAVED_DRAFT = {
  change: 'incremental',
  verification: ['tests', 'typecheck'],
  notes: 'Keep the existing public API stable.',
};

export const EXECUTION: readonly Asked[] = [
  {
    name: 'runtime',
    required: true,
    title: 'Where should the agent run?',
    subtitle: 'Cloud runs add an environment question to this flow.',
    choices: options({ local: 'Local workspace', cloud: 'Cloud workspace' }),
  },
  {
    name: 'environment',
    required: true,
    title: 'Which cloud environment should it use?',
    choices: options({ preview: 'Preview', staging: 'Staging', isolated: 'Isolated sandbox' }),
  },
  {
    name: 'approval',
    required: true,
    title: 'When should the agent request approval?',
    choices: options({
      writes: 'Before writing files',
      commands: 'Before running commands',
      sensitive: 'Only for sensitive actions',
    }),
  },
];

export const PERMISSIONS: readonly Asked[] = [
  {
    name: 'permission',
    required: true,
    title: 'What may the agent modify?',
    subtitle: 'Next is intentionally disabled until an answer is selected.',
    choices: options({
      files: 'Project files',
      tests: 'Project files and tests',
      config: 'Files, tests, and configuration',
    }),
  },
  {
    name: 'verification',
    required: true,
    title: 'What must pass before completion?',
    choices: options({
      tests: 'Tests',
      types: 'Tests and types',
      all: 'Tests, types, and visual QA',
    }),
  },
];

export const PULL_REQUEST: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'How large is the change?',
    choices: options({
      small: 'Small patch',
      medium: 'Feature-sized change',
      large: 'Cross-package change',
    }),
  },
  {
    name: 'strategy',
    required: true,
    title: 'How should commits be organized?',
    choices: options({
      single: 'Single commit',
      logical: 'Logical commits',
      squash: 'Squash before review',
    }),
  },
  {
    name: 'tests',
    required: true,
    title: 'Which tests should run?',
    choices: options({
      targeted: 'Targeted tests',
      package: 'Package suite',
      workspace: 'Full workspace',
    }),
  },
  {
    name: 'delivery',
    required: true,
    title: 'How should the work be delivered?',
    choices: options({
      patch: 'Patch only',
      commit: 'Committed locally',
      branch: 'Push a review branch',
    }),
  },
];

export const RUN: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What should the agent do?',
    subtitle: 'Choose the task for this run.',
    choices: options({
      implement: 'Implement the requested change',
      debug: 'Debug the current behavior',
      review: 'Review the implementation',
    }),
  },
  {
    name: 'review',
    required: true,
    title: 'How should the work be reviewed?',
    subtitle: 'Select the verification depth.',
    choices: options({
      targeted: 'Targeted checks',
      complete: 'Complete test suite',
      manual: 'Tests and manual QA',
    }),
  },
  {
    name: 'delivery',
    required: true,
    title: 'How should the result be delivered?',
    subtitle: 'Choose the final handoff format.',
    choices: options({
      summary: 'Concise summary',
      diff: 'Summary and changed files',
      handoff: 'Detailed review handoff',
    }),
  },
];
