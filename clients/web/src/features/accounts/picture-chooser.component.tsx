import { AvatarChooser, type AvatarChooserProps } from '@kromatv/app';
import { type ChangeEvent, useRef } from 'react';

interface PictureChooserProps extends Omit<AvatarChooserProps, 'onOwnPhoto'> {
  open: boolean;
  /** A photo of the person's own, picked from their files. */
  onPhoto: (photo: File) => void;
}

/** Where a person picks their picture in a browser: the avatars of the server,
 * and the file chooser behind the way to a photo of their own. */
export function PictureChooser(props: Readonly<PictureChooserProps>) {
  const { open, onPhoto, ...chooser } = props;
  const files = useRef<HTMLInputElement>(null);
  const onChange = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const [photo] = target.files ?? [];
    if (photo) {
      onPhoto(photo);
    }
    target.value = '';
  };
  return (
    <>
      <input ref={files} type="file" accept="image/*" hidden onChange={onChange} />
      {open ? <AvatarChooser {...chooser} onOwnPhoto={() => files.current?.click()} /> : null}
    </>
  );
}
