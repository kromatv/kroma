import type { ReactNode } from 'react';
import { Text, type TextProps } from '#ui/components/atoms/text';
import type { TypeRole } from '#ui/core';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { useQuestionnairePart } from './questionnaire-context';

type QuestionnaireLine = 'Title' | 'Subtitle' | 'Label' | 'Hint';

interface LineLook extends Pick<TextProps, 'color' | 'lines' | 'accessibilityRole'> {
  roles: Record<ControlSize, TypeRole>;
}

const LOOK: Record<QuestionnaireLine, LineLook> = {
  Title: {
    roles: { sm: 'label', md: 'cardTitle', tv: 'subheadingTv' },
    accessibilityRole: 'header',
  },
  Subtitle: { roles: { sm: 'meta', md: 'body', tv: 'bodyTv' }, color: 'textDim' },
  Label: { roles: { sm: 'label', md: 'label', tv: 'title' }, lines: 2 },
  Hint: { roles: { sm: 'meta', md: 'meta', tv: 'body' }, color: 'textDim' },
};

/** A part's line of text, set in the type role its questionnaire's size gives it. */
function Line({ part, children }: Readonly<{ part: QuestionnaireLine; children: ReactNode }>) {
  const { size } = useQuestionnairePart(part);
  const { roles, ...look } = LOOK[part];
  return (
    <Text variant={roles[size]} {...look}>
      {children}
    </Text>
  );
}

export { Line };
