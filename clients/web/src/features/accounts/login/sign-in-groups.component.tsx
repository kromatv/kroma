import type { SignInLayout, SignInPress } from '@kromatv/core';
import { Box } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { passwordLeads } from '#web/features/accounts/login/password-leads';
import { OrRule } from '#web/shared/ui/accounts/or-rule.component';
import { PressButtons } from '#web/shared/ui/accounts/press-buttons.component';

interface SignInGroupsProps {
  layout: SignInLayout;
  form: ReactNode;
  disabled: boolean;
  onPress: (press: SignInPress) => void;
}

/** The ways in that take one press and the password `form`, in the order the
 * server lists them. The group that comes first carries the main action. */
export function SignInGroups({ layout, form, disabled, onPress }: Readonly<SignInGroupsProps>) {
  const formLeads = passwordLeads(layout);
  const buttons =
    layout.presses.length > 0 ? (
      <PressButtons
        presses={layout.presses}
        primary={!formLeads}
        disabled={disabled}
        onPress={onPress}
      />
    ) : null;
  const [first, second] = formLeads ? [form, buttons] : [buttons, form];
  return (
    <Box w="100%" gap={20}>
      {first}
      {first && second ? <OrRule /> : null}
      {second}
    </Box>
  );
}
