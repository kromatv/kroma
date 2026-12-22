import type { User } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, type FocusHandle, ListRow, styles, Text, useStyles } from '@kromatv/ui/kit';
import { type RefObject, useEffect } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { PinEntry } from '../pin-entry.component';
import { pinActions, type PinPrompt, pinSubtitle } from './pin-steps';
import { usePinChange } from './use-pin-change.hook';

type Entry = RefObject<FocusHandle | null>;

/** The profile's PIN in the settings' right pane: its state, the actions on it, and
 * the keypad they open. Removing or changing a PIN asks for the current one first. */
export function PinPanel({ entry }: Readonly<{ entry: Entry }>) {
  const { user } = useAuth();
  const { step, setStep, submit } = usePinChange();
  const settled = step.kind === 'menu' && step.done;

  useEffect(() => {
    if (settled) {
      entry.current?.focus();
    }
  }, [settled, entry]);
  if (!user) {
    return null;
  }

  return step.kind === 'menu' ? (
    <PinMenu user={user} entry={entry} onChoose={setStep} />
  ) : (
    <PinQuestion step={step} onSubmit={(pin) => submit(step, pin)} />
  );
}

interface PinMenuProps {
  user: User;
  entry: Entry;
  onChoose: (step: PinPrompt) => void;
}

function PinMenu({ user, entry, onChoose }: Readonly<PinMenuProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <>
      <Text variant="bodyTv" color="textDim" style={s.description}>
        {t(user.hasPin ? 'settings.pinOnDesc' : 'settings.pinOffDesc')}
      </Text>
      {pinActions(user).map(({ icon, label, step }, index) => (
        <ListRow.Root
          key={label}
          ground="surface"
          icon={icon}
          focusHandle={index === 0 ? entry : undefined}
          onPress={() => onChoose(step)}
        >
          <ListRow.Label>{t(label)}</ListRow.Label>
        </ListRow.Root>
      ))}
    </>
  );
}

interface PinQuestionProps {
  step: PinPrompt;
  onSubmit: (pin: string) => Promise<MessageKey | undefined>;
}

function PinQuestion({ step, onSubmit }: Readonly<PinQuestionProps>) {
  const t = useT();
  const subtitle = t(pinSubtitle(step));
  return (
    <Box self="center" align="center">
      <Text variant="bodyTv" color="textDim">
        {subtitle}
      </Text>
      <PinEntry
        label={subtitle}
        onSubmit={onSubmit}
        wrongKey={step.kind === 'current' ? 'auth.pinCurrentWrong' : 'auth.pinInvalid'}
      />
    </Box>
  );
}

const sDefinition = styles({
  description: { maxW: 720, mb: 24 },
});
