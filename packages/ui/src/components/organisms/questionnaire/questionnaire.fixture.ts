export interface Asked {
  name: string;
  required?: boolean;
  multiple?: boolean;
  title: string;
  subtitle?: string;
  choices?: readonly { value: string; label: string; hint?: string }[];
  input?: { label: string; placeholder?: string };
}

export const PLAN: readonly Asked[] = [
  {
    name: 'direction',
    required: true,
    title: 'What should the agent build next?',
    subtitle: 'Choose a direction or describe another task.',
    choices: [
      {
        value: 'tool-calls',
        label: 'Tool call timeline',
        hint: 'Show what the agent ran and what came back.',
      },
      {
        value: 'approvals',
        label: 'Approval checkpoints',
        hint: 'Ask before sensitive or destructive actions.',
      },
      {
        value: 'handoffs',
        label: 'Sub-agent handoffs',
        hint: 'Make delegated work and results easier to follow.',
      },
    ],
    input: { label: 'Another agent feature', placeholder: 'Describe another feature...' },
  },
  {
    name: 'signals',
    multiple: true,
    title: 'What should every progress update include?',
    subtitle: 'Select all that apply, or skip this question.',
    choices: [
      { value: 'progress', label: 'Progress' },
      { value: 'decisions', label: 'Decisions' },
      { value: 'risks', label: 'Risks' },
      { value: 'next-step', label: 'Next step' },
    ],
  },
  {
    name: 'timing',
    required: true,
    title: 'When should work begin?',
    subtitle: 'Choose when the agent should begin the work.',
    choices: [
      { value: 'now', label: 'Start now' },
      { value: 'next-cycle', label: 'Next development cycle' },
      { value: 'backlog', label: 'Add it to the backlog' },
    ],
  },
];

export const CONTEXT: readonly Asked[] = [
  {
    name: 'context',
    required: true,
    multiple: true,
    title: 'What context should the agent inspect?',
    subtitle: 'Select every source that may affect the implementation.',
    choices: [
      { value: 'source', label: 'Relevant source files' },
      { value: 'tests', label: 'Existing tests' },
      { value: 'docs', label: 'Architecture documentation' },
      { value: 'history', label: 'Recent commit history' },
    ],
  },
];

export const APPROACH: readonly Asked[] = [
  {
    name: 'approach',
    required: true,
    title: 'How should the agent approach this refactor?',
    subtitle: 'Choose a strategy or write a more specific instruction.',
    choices: [
      { value: 'incremental', label: 'Make the smallest safe change' },
      { value: 'module', label: 'Refactor one module at a time' },
      { value: 'rewrite', label: 'Replace the implementation completely' },
    ],
    input: { label: 'Another refactoring approach', placeholder: 'Describe another approach...' },
  },
];

export const BRIEF: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What kind of change is this?',
    subtitle: 'Choose the category that best describes the work.',
    choices: [
      { value: 'feature', label: 'New feature' },
      { value: 'fix', label: 'Bug fix' },
      { value: 'refactor', label: 'Refactor' },
    ],
  },
  {
    name: 'constraints',
    title: 'Are there any implementation constraints?',
    subtitle: 'Answer if needed, or intentionally skip this question.',
    choices: [
      { value: 'no-dependencies', label: 'Do not add dependencies' },
      { value: 'no-migrations', label: 'Do not change the database' },
      { value: 'preserve-api', label: 'Preserve the public API' },
    ],
    input: {
      label: 'Another implementation constraint',
      placeholder: 'Describe another constraint...',
    },
  },
  {
    name: 'review',
    required: true,
    title: 'How should the work be reviewed?',
    subtitle: 'Choose the checks the agent should complete before handoff.',
    choices: [
      { value: 'tests', label: 'Run the test suite' },
      { value: 'diff', label: 'Review the final diff' },
      { value: 'both', label: 'Tests and diff review' },
    ],
  },
];

export const ACTION: readonly Asked[] = [
  {
    name: 'action',
    required: true,
    title: 'What should the agent do next?',
    subtitle: 'Use the displayed shortcut or navigate with the keyboard.',
    choices: [
      { value: 'inspect', label: 'Inspect the implementation' },
      { value: 'tests', label: 'Run the relevant tests' },
      { value: 'patch', label: 'Prepare the patch' },
    ],
  },
];

export const DEPTH: readonly Asked[] = [
  {
    name: 'detail',
    required: true,
    title: 'How much detail should the answer include?',
    subtitle: 'Choose the response depth.',
    choices: [
      { value: 'summary', label: 'Concise summary' },
      { value: 'complete', label: 'Complete answer' },
    ],
  },
  {
    name: 'audience',
    required: true,
    title: 'Who will read the answer?',
    subtitle: 'Public answers require complete context.',
    choices: [
      { value: 'team', label: 'My team' },
      { value: 'public', label: 'Public audience' },
    ],
  },
];

export const TASK: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What should the agent work on?',
    subtitle: 'Choose the task that should be handled next.',
    choices: [
      { value: 'fix', label: 'Fix the failing tests' },
      { value: 'refactor', label: 'Refactor the data layer' },
      { value: 'docs', label: 'Update the integration guide' },
    ],
  },
  {
    name: 'output',
    required: true,
    title: 'What should the final handoff include?',
    subtitle: 'Pick the level of detail needed for review.',
    choices: [
      { value: 'summary', label: 'Summary only' },
      { value: 'files', label: 'Summary and changed files' },
      { value: 'review', label: 'Full review handoff' },
    ],
  },
];

export const CLARIFY: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'Which files are in scope?',
    subtitle: 'Choose how broadly the agent can update the workspace.',
    choices: [
      { value: 'component', label: 'Component only' },
      { value: 'feature', label: 'Complete feature directory' },
      { value: 'workspace', label: 'Any related workspace file' },
    ],
  },
  {
    name: 'tests',
    required: true,
    title: 'How much verification is needed?',
    subtitle: 'Choose the checks the agent should run before handoff.',
    choices: [
      { value: 'targeted', label: 'Targeted tests' },
      { value: 'package', label: 'Package tests' },
      { value: 'full', label: 'Full workspace verification' },
    ],
  },
];
