import type { Asked } from './questionnaire.fixture';

export const WORKFLOW: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'What may the agent change?',
    subtitle: 'The host stores the active checkpoint while Questionnaire navigates.',
    choices: [
      { value: 'component', label: 'Only the target component' },
      { value: 'tests', label: 'Component and related tests' },
      { value: 'feature', label: 'The complete feature area' },
    ],
  },
  {
    name: 'checks',
    required: true,
    title: 'Which verification level should it use?',
    choices: [
      { value: 'targeted', label: 'Targeted tests' },
      { value: 'package', label: 'Package tests and typecheck' },
      { value: 'full', label: 'Full workspace verification' },
    ],
  },
  {
    name: 'output',
    required: true,
    title: 'What should the agent return when finished?',
    choices: [
      { value: 'summary', label: 'Concise summary' },
      { value: 'diff', label: 'Summary with changed files' },
      { value: 'handoff', label: 'Detailed implementation handoff' },
    ],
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
    choices: [
      { value: 'incremental', label: 'Incremental migration' },
      { value: 'cutover', label: 'Single cutover' },
    ],
  },
  {
    name: 'verification',
    required: true,
    multiple: true,
    title: 'How should the migration be verified?',
    subtitle: 'These checks were selected during the previous session.',
    choices: [
      { value: 'tests', label: 'Run migration tests' },
      { value: 'typecheck', label: 'Run the typecheck' },
      { value: 'manual', label: 'Perform a manual smoke test' },
    ],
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
    choices: [
      { value: 'local', label: 'Local workspace' },
      { value: 'cloud', label: 'Cloud workspace' },
    ],
  },
  {
    name: 'environment',
    required: true,
    title: 'Which cloud environment should it use?',
    choices: [
      { value: 'preview', label: 'Preview' },
      { value: 'staging', label: 'Staging' },
      { value: 'isolated', label: 'Isolated sandbox' },
    ],
  },
  {
    name: 'approval',
    required: true,
    title: 'When should the agent request approval?',
    choices: [
      { value: 'writes', label: 'Before writing files' },
      { value: 'commands', label: 'Before running commands' },
      { value: 'sensitive', label: 'Only for sensitive actions' },
    ],
  },
];

export const PERMISSIONS: readonly Asked[] = [
  {
    name: 'permission',
    required: true,
    title: 'What may the agent modify?',
    subtitle: 'Next is intentionally disabled until an answer is selected.',
    choices: [
      { value: 'files', label: 'Project files' },
      { value: 'tests', label: 'Project files and tests' },
      { value: 'config', label: 'Files, tests, and configuration' },
    ],
  },
  {
    name: 'verification',
    required: true,
    title: 'What must pass before completion?',
    choices: [
      { value: 'tests', label: 'Tests' },
      { value: 'types', label: 'Tests and types' },
      { value: 'all', label: 'Tests, types, and visual QA' },
    ],
  },
];

export const PULL_REQUEST: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'How large is the change?',
    choices: [
      { value: 'small', label: 'Small patch' },
      { value: 'medium', label: 'Feature-sized change' },
      { value: 'large', label: 'Cross-package change' },
    ],
  },
  {
    name: 'strategy',
    required: true,
    title: 'How should commits be organized?',
    choices: [
      { value: 'single', label: 'Single commit' },
      { value: 'logical', label: 'Logical commits' },
      { value: 'squash', label: 'Squash before review' },
    ],
  },
  {
    name: 'tests',
    required: true,
    title: 'Which tests should run?',
    choices: [
      { value: 'targeted', label: 'Targeted tests' },
      { value: 'package', label: 'Package suite' },
      { value: 'workspace', label: 'Full workspace' },
    ],
  },
  {
    name: 'delivery',
    required: true,
    title: 'How should the work be delivered?',
    choices: [
      { value: 'patch', label: 'Patch only' },
      { value: 'commit', label: 'Committed locally' },
      { value: 'branch', label: 'Push a review branch' },
    ],
  },
];

export const RUN: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What should the agent do?',
    subtitle: 'Choose the task for this run.',
    choices: [
      { value: 'implement', label: 'Implement the requested change' },
      { value: 'debug', label: 'Debug the current behavior' },
      { value: 'review', label: 'Review the implementation' },
    ],
  },
  {
    name: 'review',
    required: true,
    title: 'How should the work be reviewed?',
    subtitle: 'Select the verification depth.',
    choices: [
      { value: 'targeted', label: 'Targeted checks' },
      { value: 'complete', label: 'Complete test suite' },
      { value: 'manual', label: 'Tests and manual QA' },
    ],
  },
  {
    name: 'delivery',
    required: true,
    title: 'How should the result be delivered?',
    subtitle: 'Choose the final handoff format.',
    choices: [
      { value: 'summary', label: 'Concise summary' },
      { value: 'diff', label: 'Summary and changed files' },
      { value: 'handoff', label: 'Detailed review handoff' },
    ],
  },
];
