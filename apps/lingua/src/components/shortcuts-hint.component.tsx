import { Row } from '@kromatv/ui/kit/atoms/box';
import { Kbd } from '@kromatv/ui/kit/atoms/kbd';
import { KeyHint } from '#site/components/key-hint.component';
import { useKeyLabels } from '#site/lib/use-key-labels.hook';

/** The editor's keyboard shortcuts, in one quiet line. */
export function ShortcutsHint() {
  const { modifier, option } = useKeyLabels();
  return (
    <Row gap={16} wrap align="center" aria-label="Keyboard shortcuts">
      <KeyHint label="save and next" labelGap={4}>
        <Kbd>{modifier}</Kbd>
        <Kbd icon="corner-down-left" />
      </KeyHint>
      <KeyHint label="previous / next" labelGap={4}>
        <Kbd>{modifier}</Kbd>
        <Kbd icon="arrow-up" />
        <Kbd icon="arrow-down" />
      </KeyHint>
      <KeyHint label="insert variable" labelGap={4}>
        <Kbd>{option}</Kbd>
        <Kbd>V</Kbd>
      </KeyHint>
      <KeyHint label="search" labelGap={4}>
        <Kbd>{modifier}</Kbd>
        <Kbd>K</Kbd>
      </KeyHint>
    </Row>
  );
}
