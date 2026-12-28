import { Box, Field, SegmentGroup } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Letters, LetterWeight } from '../../design/icon-design';
import { withGlyph } from '../../design/with-glyph';
import { useIcon } from '../state/studio-context';

const WEIGHTS: Readonly<Record<LetterWeight, string>> = {
  500: 'Medium',
  700: 'Bold',
  900: 'Black',
};

interface Typed {
  text: string;
  weight: LetterWeight;
}

interface TypedProps {
  typed: Typed;
  onChange: (typed: Typed) => void;
}

function useTyped(): TypedProps {
  const { design, change } = useIcon();
  const { glyph } = design;
  const [typed, setTyped] = useState<Typed>(
    glyph.kind === 'letters' ? glyph : { text: '', weight: '700' },
  );
  const onChange = ({ text, weight }: Typed) => {
    setTyped({ text, weight });
    if (Letters.safeParse(text).success) {
      change((now) => withGlyph(now, { kind: 'letters', text, weight }), 'letters');
    }
  };
  return { typed, onChange };
}

function Weight({ typed, onChange }: Readonly<TypedProps>) {
  return (
    <SegmentGroup.Root
      label="Weight"
      size="sm"
      stretch
      value={typed.weight}
      onValueChange={(weight) => onChange({ ...typed, weight })}
    >
      {LetterWeight.options.map((option) => (
        <SegmentGroup.Item key={option} value={option}>
          <SegmentGroup.Label>{WEIGHTS[option]}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}

/** One to three letters in place of an icon. */
export function LettersPanel() {
  const { settle } = useIcon();
  const { typed, onChange } = useTyped();
  const wrong = typed.text !== '' && !Letters.safeParse(typed.text).success;
  return (
    <Box gap={16}>
      <Field.Root
        label="Letters"
        value={typed.text}
        error={wrong ? 'One to three letters, without accents' : undefined}
        onValueChange={(text) => onChange({ ...typed, text })}
      >
        <Field.Input placeholder="K" onBlur={settle} />
        <Field.Hint>One to three letters, digits or signs</Field.Hint>
      </Field.Root>
      <Weight typed={typed} onChange={onChange} />
    </Box>
  );
}
