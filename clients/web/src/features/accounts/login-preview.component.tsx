import type { SignInPreviewProps } from '@kromatv/admin';
import { signInLayout } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, Field } from '@kromatv/ui/kit';
import { OrRule } from '#web/shared/ui/accounts/or-rule.component';
import { PressButtons } from '#web/shared/ui/accounts/press-buttons.component';

const still = () => undefined;

const STAND_INS = [
  { icon: 'user', key: 'auth.emailOrUsername' },
  { icon: 'lock', key: 'auth.password' },
] as const;

function PasswordStandIn({ primary }: Readonly<{ primary: boolean }>) {
  const t = useT();
  return (
    <Box w="100%" gap={12}>
      {STAND_INS.map(({ icon, key }) => (
        <Field.Root key={key} w="100%" size="md" label={t(key)} hideLabel>
          <Field.Input icon={icon} placeholder={t(key)} value="" onValueChange={still} readOnly />
        </Field.Root>
      ))}
      <Box mt={4}>
        <Button
          block
          size="md"
          variant={primary ? 'primary' : 'glass'}
          label={t('auth.login')}
          onPress={still}
          disabled
        />
      </Box>
    </Box>
  );
}

/** The web sign-in screen's buttons and fields for `methods`, in the order
 * and with the lead the screen's own rule gives them, drawn inert for the
 * admin's preview. */
export function LoginPreview({ methods }: Readonly<SignInPreviewProps>) {
  const layout = signInLayout(methods);
  const formLeads = layout.lead === 'password' || layout.presses.length === 0;
  const buttons =
    layout.presses.length > 0 ? (
      <PressButtons
        presses={layout.presses}
        primary={!formLeads}
        disabled={false}
        onPress={still}
      />
    ) : null;
  const password = layout.password ? <PasswordStandIn primary={formLeads} /> : null;
  const [first, second] = formLeads ? [password, buttons] : [buttons, password];
  return (
    <div inert>
      <Box w="100%" gap={20}>
        {first}
        {first && second ? <OrRule /> : null}
        {second}
      </Box>
    </div>
  );
}
