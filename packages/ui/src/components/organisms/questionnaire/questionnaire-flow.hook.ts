import { useState } from 'react';
import {
  type StepperFlow,
  type StepperValueDetails,
  useSteps,
} from '#ui/components/molecules/stepper';
import { type ChangeDetails, type ControlOf, useControl } from '#ui/lib/control';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type {
  QuestionnaireMember,
  QuestionnaireMoves,
  QuestionnaireShortcuts,
  QuestionnaireState,
  QuestionnaireSubmitDetails,
} from './questionnaire-context';
import {
  answered,
  NO_ANSWERS,
  type QuestionnaireAnswer,
  type QuestionnaireAnswers,
  type QuestionnaireItemStatus,
  questionnaireControl,
  sameAnswers,
} from './questionnaire-control';
import { useFlags, useMembers } from './questionnaire-members.hook';

interface QuestionnaireFlowOptions {
  item?: string;
  defaultItem?: string;
  onItemChange?: (next: string, details: StepperValueDetails) => void;
  value?: QuestionnaireAnswers;
  defaultValue?: QuestionnaireAnswers;
  onValueChange?: (next: QuestionnaireAnswers, details: ChangeDetails) => void;
  shortcuts?: QuestionnaireShortcuts;
  onSubmit?: (answers: QuestionnaireAnswers, details: QuestionnaireSubmitDetails) => void;
  onReset?: () => void;
  first?: string;
  engaged: () => boolean;
}

type Answers = ControlOf<typeof questionnaireControl>;

interface MoveDeps {
  flow: StepperFlow;
  members: readonly QuestionnaireMember[];
  control: Answers;
  flags: ReturnType<typeof useFlags>;
  land: () => void;
  options: QuestionnaireFlowOptions;
}

function blocking({ members, control }: Pick<MoveDeps, 'members' | 'control'>) {
  return (name: string) =>
    members.some((each) => each.name === name && each.required && !each.disabled) &&
    !answered(control.value[name]);
}

function useMoves(deps: MoveDeps): QuestionnaireMoves {
  const { flow, members, control, flags, land, options } = deps;
  const blocks = blocking(deps);
  const refuse = (name: string) => {
    flags.flag(name);
    flow.goTo(name);
    land();
  };
  const next = useStableCallback(() => {
    if (blocks(flow.value)) {
      refuse(flow.value);
      return;
    }
    flow.next();
    land();
  });
  const submit = useStableCallback(() => {
    const missing = members.find((each) => blocks(each.name));
    if (missing) {
      refuse(missing.name);
      return;
    }
    options.onSubmit?.(control.value, { skipped: control.skipped });
  });
  return { next, submit, ...useSideMoves(deps) };
}

function useSideMoves({ flow, control, flags, land, options }: MoveDeps) {
  const previous = useStableCallback(() => {
    flow.previous();
    land();
  });
  const skip = useStableCallback(() => {
    control.skip(flow.value);
    flags.unflag(flow.value);
    flow.next();
    land();
  });
  const reset = useStableCallback(() => {
    control.reset(options.defaultValue ?? NO_ANSWERS);
    flags.clear();
    options.onReset?.();
  });
  return { previous, skip, reset };
}

function useAnswering(control: Answers, flags: ReturnType<typeof useFlags>) {
  const answer = useStableCallback((name: string, next: QuestionnaireAnswer) => {
    control.answer(name, next);
    if (answered(next)) {
      flags.unflag(name);
    }
  });
  const toggle = useStableCallback((name: string, choice: string) => {
    control.toggle(name, choice);
    flags.unflag(name);
  });
  const statusOf = (name: string): QuestionnaireItemStatus => {
    if (control.skipped.includes(name)) {
      return 'skipped';
    }
    return answered(control.value[name]) ? 'answered' : 'unanswered';
  };
  return { answer, toggle, statusOf };
}

function useItemFlow(options: QuestionnaireFlowOptions, members: readonly QuestionnaireMember[]) {
  const order = members.map((each) => each.name);
  const off = members.filter((each) => each.disabled).map((each) => each.name);
  const flow = useSteps(order, {
    value: options.item,
    defaultValue: options.defaultItem,
    onValueChange: options.onItemChange,
    disabled: off,
  });
  const live = order.filter((name) => !off.includes(name));
  const asked = options.item ?? options.defaultItem ?? options.first ?? '';
  const readout = {
    item: order.length === 0 ? asked : flow.value,
    position: live.indexOf(flow.value) + 1,
    count: live.length,
    canGoPrevious: flow.canGoPrevious,
    canGoNext: flow.canGoNext,
    optional: !members.some((each) => each.name === flow.value && each.required),
  };
  return { flow, readout };
}

/** The questionnaire's whole state: the items, the one showing, the answers,
 *  and the moves the action parts make. */
function useQuestionnaireFlow(options: QuestionnaireFlowOptions): QuestionnaireState {
  const { size } = useEntryDefaults();
  const { members, place, drop } = useMembers();
  const { flow, readout } = useItemFlow(options, members);
  const [control] = useControl(questionnaireControl, {
    value: options.value,
    defaultValue: options.defaultValue,
    onValueChange: options.onValueChange,
  });
  const flags = useFlags();
  const [landing, setLanding] = useState(0);
  const land = useStableCallback(() => setLanding((at) => at + 1));
  return {
    ...useMoves({ flow, members, control, flags, land, options }),
    ...useAnswering(control, flags),
    engaged: options.engaged,
    ...readout,
    resettable: !sameAnswers(control.value, options.defaultValue ?? NO_ANSWERS),
    answers: control.value,
    size,
    shortcuts: options.shortcuts,
    landing,
    flagged: (name: string) => flags.flags.includes(name),
    place,
    drop,
  };
}

export type { QuestionnaireFlowOptions };
export { useQuestionnaireFlow };
