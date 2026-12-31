import type { ControlSize } from '#ui/lib/field/field-shell';
import { posterArt } from '#ui/lib/image/sample-art';
import { AvatarPicker } from './avatar-picker.component';

const GROUPS = [
  { title: 'Say hello', from: 0 },
  { title: 'Party', from: 3 },
] as const;

const PER_GROUP = [0, 1, 2, 3, 4, 5];

interface PicturesProps {
  defaultValue?: string | null;
  size?: ControlSize;
  aspect?: number;
}

export function Pictures({ defaultValue = null, size, aspect }: Readonly<PicturesProps>) {
  return (
    <AvatarPicker.Root label="Your picture" defaultValue={defaultValue} size={size} aspect={aspect}>
      {GROUPS.map(({ title, from }) => (
        <AvatarPicker.Group key={title}>
          <AvatarPicker.GroupLabel>{title}</AvatarPicker.GroupLabel>
          {PER_GROUP.map((index) => (
            <AvatarPicker.Item
              key={index}
              value={`${title} ${index + 1}`}
              label={`${title}, ${index + 1}`}
              src={posterArt(from + index)}
            />
          ))}
        </AvatarPicker.Group>
      ))}
    </AvatarPicker.Root>
  );
}
