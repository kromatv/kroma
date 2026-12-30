import { entryLogo, entryTitle, type HomeEntry } from '@kromatv/core';
import { Img, Text, type TypeRole, useDirection } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';

interface TitleNameProps {
  entry: HomeEntry;
  /** The room the logo has, its foot and its start on the edges of it. */
  width: number;
  height: number;
  /** The type of a name with no logo. */
  variant: TypeRole;
}

/** A title's name over its picture: its logo, or its name in type where it has none. */
export function TitleName({ entry, width, height, variant }: Readonly<TitleNameProps>) {
  const client = useClient();
  const start = useDirection() === 'rtl' ? 'right' : 'left';
  const logo = entryLogo(client, entry, { width });

  if (!logo) {
    return (
      <Text variant={variant} lines={2} accessibilityRole="header">
        {entryTitle(entry)}
      </Text>
    );
  }
  return (
    <Img
      src={logo}
      alt={entryTitle(entry)}
      fit="contain"
      position={`${start} bottom`}
      style={{ width, height }}
    />
  );
}
