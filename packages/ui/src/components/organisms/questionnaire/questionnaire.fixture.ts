export interface Asked {
  name: string;
  required?: boolean;
  multiple?: boolean;
  title: string;
  subtitle?: string;
  choices?: readonly { value: string; label: string; hint?: string }[];
  input?: { label: string; placeholder?: string };
}

export const options = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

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
    choices: options({
      progress: 'Progress',
      decisions: 'Decisions',
      risks: 'Risks',
      'next-step': 'Next step',
    }),
  },
  {
    name: 'timing',
    required: true,
    title: 'When should work begin?',
    subtitle: 'Choose when the agent should begin the work.',
    choices: options({
      now: 'Start now',
      'next-cycle': 'Next development cycle',
      backlog: 'Add it to the backlog',
    }),
  },
];

export const CONTEXT: readonly Asked[] = [
  {
    name: 'context',
    required: true,
    multiple: true,
    title: 'What context should the agent inspect?',
    subtitle: 'Select every source that may affect the implementation.',
    choices: options({
      source: 'Relevant source files',
      tests: 'Existing tests',
      docs: 'Architecture documentation',
      history: 'Recent commit history',
    }),
  },
];

export const APPROACH: readonly Asked[] = [
  {
    name: 'approach',
    required: true,
    title: 'How should the agent approach this refactor?',
    subtitle: 'Choose a strategy or write a more specific instruction.',
    choices: options({
      incremental: 'Make the smallest safe change',
      module: 'Refactor one module at a time',
      rewrite: 'Replace the implementation completely',
    }),
    input: { label: 'Another refactoring approach', placeholder: 'Describe another approach...' },
  },
];

export const BRIEF: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What kind of change is this?',
    subtitle: 'Choose the category that best describes the work.',
    choices: options({ feature: 'New feature', fix: 'Bug fix', refactor: 'Refactor' }),
  },
  {
    name: 'constraints',
    title: 'Are there any implementation constraints?',
    subtitle: 'Answer if needed, or intentionally skip this question.',
    choices: options({
      'no-dependencies': 'Do not add dependencies',
      'no-migrations': 'Do not change the database',
      'preserve-api': 'Preserve the public API',
    }),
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
    choices: options({
      tests: 'Run the test suite',
      diff: 'Review the final diff',
      both: 'Tests and diff review',
    }),
  },
];

export const ACTION: readonly Asked[] = [
  {
    name: 'action',
    required: true,
    title: 'What should the agent do next?',
    subtitle: 'Use the displayed shortcut or navigate with the keyboard.',
    choices: options({
      inspect: 'Inspect the implementation',
      tests: 'Run the relevant tests',
      patch: 'Prepare the patch',
    }),
  },
];

export const DEPTH: readonly Asked[] = [
  {
    name: 'detail',
    required: true,
    title: 'How much detail should the answer include?',
    subtitle: 'Choose the response depth.',
    choices: options({ summary: 'Concise summary', complete: 'Complete answer' }),
  },
  {
    name: 'audience',
    required: true,
    title: 'Who will read the answer?',
    subtitle: 'Public answers require complete context.',
    choices: options({ team: 'My team', public: 'Public audience' }),
  },
];

export const TASK: readonly Asked[] = [
  {
    name: 'task',
    required: true,
    title: 'What should the agent work on?',
    subtitle: 'Choose the task that should be handled next.',
    choices: options({
      fix: 'Fix the failing tests',
      refactor: 'Refactor the data layer',
      docs: 'Update the integration guide',
    }),
  },
  {
    name: 'output',
    required: true,
    title: 'What should the final handoff include?',
    subtitle: 'Pick the level of detail needed for review.',
    choices: options({
      summary: 'Summary only',
      files: 'Summary and changed files',
      review: 'Full review handoff',
    }),
  },
];

export const CLARIFY: readonly Asked[] = [
  {
    name: 'scope',
    required: true,
    title: 'Which files are in scope?',
    subtitle: 'Choose how broadly the agent can update the workspace.',
    choices: options({
      component: 'Component only',
      feature: 'Complete feature directory',
      workspace: 'Any related workspace file',
    }),
  },
  {
    name: 'tests',
    required: true,
    title: 'How much verification is needed?',
    subtitle: 'Choose the checks the agent should run before handoff.',
    choices: options({
      targeted: 'Targeted tests',
      package: 'Package tests',
      full: 'Full workspace verification',
    }),
  },
];
