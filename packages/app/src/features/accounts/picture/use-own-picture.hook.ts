import type { AccountAvatar, User } from '@kromatv/client/accounts';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useSignedInClient } from '#app/shared/platform/app-platform';

export interface OwnPictureProps {
  user: User;
  /** Picks a photo from the device. Resolves null when the person picks none. */
  pickPhoto: () => Promise<Blob | null>;
  /** Told the picture the server saved. */
  onChange: (worn: Pick<User, 'avatarUrl'>) => void;
}

export function useOwnPicture({ pickPhoto, onChange }: OwnPictureProps) {
  const { accounts } = useSignedInClient();
  const [choosing, setChoosing] = useState(false);
  const { mutate, isPending, isError } = useMutation({
    mutationFn: (photo: Blob) => accounts.uploadAvatar(photo),
    onSuccess: ({ avatarUrl }) => onChange({ avatarUrl }),
  });

  const wear = async ({ id }: AccountAvatar) => {
    const { user } = await accounts.update({ avatar: id });
    onChange({ avatarUrl: user.avatarUrl });
  };

  const pick = async () => {
    const photo = await pickPhoto();
    if (photo) {
      setChoosing(false);
      mutate(photo);
    }
  };

  return { choosing, setChoosing, sending: isPending, failed: isError, wear, pick };
}
