import { useT } from '@kromatv/ui';
import { Box, Button, Field, Text } from '@kromatv/ui/kit';
import { OwnPicture } from '#app/features/accounts/picture/own-picture.component';
import type { OwnPictureProps } from '#app/features/accounts/picture/use-own-picture.hook';
import { useWelcome, type WelcomeProps } from './use-welcome.hook';

const WIDTH = 380;

function Greeting() {
  const t = useT();
  return (
    <Box gap={8}>
      <Text variant="heading" accessibilityRole="header" textAlign="center">
        {t('auth.welcomeTitle')}
      </Text>
      <Text variant="body" color="textMuted" textAlign="center">
        {t('auth.welcomeBody')}
      </Text>
    </Box>
  );
}

function NameField({
  welcome: { typed, setTyped, error, go },
}: Readonly<{ welcome: ReturnType<typeof useWelcome> }>) {
  const t = useT();
  return (
    <Field.Root
      w="100%"
      size="md"
      label={t('auth.username')}
      value={typed}
      onValueChange={setTyped}
      error={error}
    >
      <Field.Input icon="user" autoComplete="username" onSubmit={go} />
      <Field.Hint />
    </Field.Root>
  );
}

/** What a person sees the first time they come in with an account made for
 *  them: the picture and the name it was given, theirs to change before the
 *  app opens. */
export function Welcome({
  pickPhoto,
  ...props
}: Readonly<WelcomeProps & Pick<OwnPictureProps, 'pickPhoto'>>) {
  const t = useT();
  const welcome = useWelcome(props);
  return (
    <Box w="100%" maxW={WIDTH} self="center" align="center" gap={24}>
      <Greeting />
      <OwnPicture user={props.user} pickPhoto={pickPhoto} onChange={props.onChange} />
      <NameField welcome={welcome} />
      <Button
        block
        size="md"
        label={t('flow.continue')}
        loading={welcome.busy}
        disabled={!welcome.ready}
        onPress={welcome.go}
      />
    </Box>
  );
}
