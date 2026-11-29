import { Row } from '#ui/components/atoms/box';
import type { IconName } from '#ui/components/atoms/icon';
import { Kbd } from '#ui/components/atoms/kbd';

const MODIFIER: Readonly<Record<string, IconName>> = {
  '⌘': 'command',
  '⇧': 'arrow-big-up',
  '⌥': 'alt',
  '⌃': 'chevron-up',
  '⌫': 'backspace',
};

function Cap({ letter }: Readonly<{ letter: string }>) {
  const glyph = MODIFIER[letter];
  return glyph ? <Kbd icon={glyph} /> : <Kbd>{letter}</Kbd>;
}

function Shortcut({ keys }: Readonly<{ keys: string }>) {
  return (
    <Row gap={3} shrink={0}>
      {Array.from(keys, (letter) => (
        <Cap key={letter} letter={letter} />
      ))}
    </Row>
  );
}

export { Shortcut };
