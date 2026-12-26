import { useState } from 'react';
import { NONE } from '#ui/lib/parts/one-or-many';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { QuestionnaireMember } from './questionnaire-context';

const NO_MEMBERS: readonly QuestionnaireMember[] = [];

function placed(
  current: readonly QuestionnaireMember[],
  member: QuestionnaireMember,
): readonly QuestionnaireMember[] {
  const at = current.findIndex((each) => each.name === member.name);
  if (at === -1) {
    return [...current, member];
  }
  const was = current[at];
  if (was?.required === member.required && was.disabled === member.disabled) {
    return current;
  }
  return current.map((each, index) => (index === at ? member : each));
}

/** The items a questionnaire holds, in the order they mounted. An item keeps
 *  its place when it turns required or disabled. */
function useMembers() {
  const [members, setMembers] = useState(NO_MEMBERS);
  const place = useStableCallback((member: QuestionnaireMember) => {
    setMembers((current) => placed(current, member));
  });
  const drop = useStableCallback((name: string) => {
    setMembers((current) => current.filter((each) => each.name !== name));
  });
  return { members, place, drop };
}

/** The items showing the error a refused move raised, until they are answered. */
function useFlags() {
  const [flags, setFlags] = useState(NONE);
  const flag = useStableCallback((name: string) => {
    setFlags((current) => (current.includes(name) ? current : [...current, name]));
  });
  const unflag = useStableCallback((name: string) => {
    setFlags((current) =>
      current.includes(name) ? current.filter((each) => each !== name) : current,
    );
  });
  const clear = useStableCallback(() => setFlags(NONE));
  return { flags, flag, unflag, clear };
}

export { useFlags, useMembers };
