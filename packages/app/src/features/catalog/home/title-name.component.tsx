import { entryTitle, type HomeEntry } from '@kromatv/core';
import { Img, Text, type TextProps, type TypeRole, useDirection } from '@kromatv/ui/kit';
import { type TitleTone, useTitleLogo } from './use-title-logo.hook';

const INK = { art: 'white', page: 'text' } as const;

interface TitleNameProps {
  entry: HomeEntry;
  /** The room the logo has, its foot and its start on the edges of it. */
  width: number;
  height: number;
  /** The type of a name with no logo. */
  variant: TypeRole;
  /** The rank of a name with no logo among the headings, or the one of its type. */
  level?: TextProps['level'];
  tone?: TitleTone;
}

/** A title's name over its picture: its logo, or its name in type where it has none. */
export function TitleName(props: Readonly<TitleNameProps>) {
  const { entry, width, height, tone = 'art', ...name } = props;
  const start = useDirection() === 'rtl' ? 'right' : 'left';
  const logo = useTitleLogo(width, tone)(entry);

  if (!logo) {
    return (
      <Text {...name} color={INK[tone]} lines={2} onArt accessibilityRole="header">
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
