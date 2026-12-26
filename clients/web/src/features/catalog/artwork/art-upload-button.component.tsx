import { useT } from '@kromatv/ui';
import { Button, type ButtonProps, classes, styles } from '@kromatv/ui/kit';
import { type ChangeEvent, useRef } from 'react';

const s = styles({ hidden: { display: 'none' } });

const takeFile = (onFile: (file: File) => void) => (e: ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (file) {
    onFile(file);
  }
  e.target.value = '';
};

type ArtUploadButtonProps = Pick<ButtonProps, 'loading' | 'disabled' | 'style'> &
  Readonly<{ onFile: (file: File) => void }>;

/** Opens the browser's file picker on the pictures the server reads, and hands
 * over the one picked. */
export function ArtUploadButton({ onFile, ...button }: ArtUploadButtonProps) {
  const t = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className={classes(s.hidden)}
        onChange={takeFile(onFile)}
      />
      <Button
        {...button}
        variant="glass"
        size="sm"
        icon="upload"
        label={t('artwork.upload')}
        onPress={() => fileRef.current?.click()}
      />
    </>
  );
}
