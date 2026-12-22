import { Text } from '@kromatv/ui/kit';

const sameName = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'accent' }) === 0;

/** The hero's title, with the title in its original language under it when the
 * two differ by more than their case. */
export function HeroTitle({
  title,
  originalTitle,
}: Readonly<{ title: string; originalTitle: string | null | undefined }>) {
  const other = originalTitle && !sameName(originalTitle, title) ? originalTitle : null;
  return (
    <>
      <h1>
        <Text variant="h1" mb={other ? 6 : 16} onArt>
          {title}
        </Text>
      </h1>
      {other ? (
        <Text variant="label" color="white/72" mb={16} onArt>
          {other}
        </Text>
      ) : null}
    </>
  );
}
