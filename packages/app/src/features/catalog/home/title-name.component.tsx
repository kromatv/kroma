import { entryLogo, entryTitle, type HomeEntry } from '@kromatv/core';
import { Img, Text, type TextProps, type TypeRole, useDirection } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const SHARP = 2;

interface TitleNameProps {
  entry: HomeEntry;
  /** The room the logo has, its foot and its start on the edges of it. */
  width: number;
  height: number;
  /** The type of a name with no logo. */
  variant: TypeRole;
  /** The rank of a name with no logo among the headings, or the one of its type. */
  level?: TextProps['level'];
}

/** A title's name over its picture: its logo, or its name in type where it has none. */
export function TitleName({ entry, width, height, ...name }: Readonly<TitleNameProps>) {
  const { client, imageUrl } = useAppPlatform();
  const start = useDirection() === 'rtl' ? 'right' : 'left';
  const logo = client && entryLogo(client, entry, Math.round(width * SHARP));

  if (!logo) {
    return (
      <Text {...name} color="white" lines={2} onArt accessibilityRole="header">
        {entryTitle(entry)}
      </Text>
    );
  }
  return (
    <Img
      src={imageUrl(logo)}
      alt={entryTitle(entry)}
      fit="contain"
      position={`${start} bottom`}
      style={{ width, height }}
    />
  );
}
