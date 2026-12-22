import { Box, Button, type ButtonProps, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ProfileNote } from '#mobile/components/profile/profile-note.component';
import type { Saving } from '#mobile/components/profile/saving.hook';
import { radius, spacing } from '#mobile/lib/theme';

interface ProfileFormProps extends Pick<ButtonProps, 'variant' | 'label' | 'disabled'> {
  saving: Saving;
  onSave: () => void;
  children: ReactNode;
}

/** A card of fields, the button that saves them and how the last save ended. */
export function ProfileForm(props: Readonly<ProfileFormProps>) {
  const { saving, onSave, children, ...button } = props;
  const s = useStyles(sDefinition);

  return (
    <Box style={s.card}>
      {children}
      <Button {...button} onPress={onSave} loading={saving.busy} style={s.submit} />
      <ProfileNote note={saving.note} />
    </Box>
  );
}

const sDefinition = styles({
  card: { gap: 10, p: spacing.md, bg: 'surface1', radius: radius.lg, border: 'border' },
  submit: { mt: 4 },
});
