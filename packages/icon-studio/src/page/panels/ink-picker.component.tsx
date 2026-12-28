import { Box, Field, Focusable, Popover, styles } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { inkOf, type Shade, shadeOf, typedInk } from '../lib/ink-space';
import { useIcon } from '../state/studio-context';
import { HueBar, ShadeArea } from './ink-area.component';

interface InkPickerProps {
  label: string;
  ink: string;
  onChange: (ink: string) => void;
  children?: ReactNode;
}

type InkProps = Readonly<Omit<InkPickerProps, 'children'>>;

function Written({ label, ink, onChange }: InkProps) {
  const { settle } = useIcon();
  const [typed, setTyped] = useState<string | null>(null);
  const type = (text: string) => {
    setTyped(text);
    const read = typedInk(text);
    if (read) {
      onChange(read);
    }
  };
  const leave = () => {
    setTyped(null);
    settle();
  };
  return (
    <Field.Root
      label={`${label}, written as #3F5EFB`}
      hideLabel
      size="sm"
      value={typed ?? ink}
      onValueChange={type}
    >
      <Field.Input onBlur={leave} />
    </Field.Root>
  );
}

function Shades({ ink, onChange }: Omit<InkProps, 'label'>) {
  const { settle } = useIcon();
  const [shade, setShade] = useState(() => shadeOf(ink));
  const shown = inkOf(shade) === ink ? shade : shadeOf(ink);
  const pick = (next: Shade) => {
    setShade(next);
    onChange(inkOf(next));
  };
  return (
    <>
      <ShadeArea shade={shown} onChange={pick} onDone={settle} />
      <HueBar shade={shown} onChange={pick} onDone={settle} />
    </>
  );
}

/** A colour, and the panel that changes it. */
export function InkPicker({ children, ...picked }: Readonly<InkPickerProps>) {
  const { label, ink } = picked;
  return (
    <Popover.Root label={label} presentation="panel">
      <Popover.Trigger asChild>
        <Focusable label={`${label}: ${ink}`} style={[s.well, { backgroundColor: ink }]} />
      </Popover.Trigger>
      <Popover.Popup align="start" width={260}>
        <Box gap={14}>
          <Shades ink={ink} onChange={picked.onChange} />
          <Written {...picked} />
        </Box>
        {children}
      </Popover.Popup>
    </Popover.Root>
  );
}

const s = styles({
  well: { w: 40, h: 40, radius: 'md', borderWidth: 2, borderColor: 'tint/24' },
});
