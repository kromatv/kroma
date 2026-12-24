import { ActionRow, Box, Button, type ButtonProps } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { ProfileNote } from '#mobile/components/profile/profile-note.component';
import type { Saving } from '#mobile/components/profile/saving.hook';

interface ProfileFormProps extends Pick<ButtonProps, 'variant' | 'label' | 'disabled'> {
  saving: Saving;
  onSave: () => void;
  children: ReactNode;
}

/** The fields of a form, the button that saves them and how the last save
 *  ended. */
export function ProfileForm(props: Readonly<ProfileFormProps>) {
  const { saving, onSave, children, ...button } = props;

  return (
    <Box gap={16}>
      {children}
      <ActionRow>
        <Button {...button} onPress={onSave} loading={saving.busy} />
      </ActionRow>
      <ProfileNote note={saving.note} />
    </Box>
  );
}
