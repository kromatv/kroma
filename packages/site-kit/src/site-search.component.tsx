import { IconButton } from '@kromatv/ui/kit/atoms/icon-button';
import { Field } from '@kromatv/ui/kit/molecules/field';

export interface SiteSearchProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
}

function Clear({ onPress }: Readonly<{ onPress: () => void }>) {
  return (
    <IconButton
      variant="ghost"
      diameter={24}
      glyph={16}
      icon="x"
      label="Clear search"
      onPress={onPress}
    />
  );
}

/** The filter over a list a site already loaded. */
export function SiteSearch({ label, placeholder, value, onChange }: Readonly<SiteSearchProps>) {
  return (
    <Field.Root label={label} hideLabel grow={1} shrink={1} basis={280} minW={0} maxW={420}>
      <Field.Input
        type="search"
        icon="search"
        placeholder={placeholder}
        value={value}
        onValueChange={onChange}
        trailing={value ? <Clear onPress={() => onChange('')} /> : null}
      />
    </Field.Root>
  );
}
