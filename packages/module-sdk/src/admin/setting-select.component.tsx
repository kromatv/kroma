import type { OptionNames } from '@kromatv/client/admin';
import { countryName } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Select } from '@kromatv/ui/kit';
import { langTagName } from './lang-tag-name';

interface Named {
  value: string;
  name: string;
}

/** Keeps the current value selectable even if it isn't in the list, so a
 * stored setting the schema no longer names still shows. Options that are
 * codes of `names` read as their names, sorted by name after the options that
 * are not codes. */
export function SettingSelect({
  label,
  value,
  options,
  names,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  options: string[];
  names?: OptionNames;
  onChange: (v: string) => void;
}>) {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  const named = useNamedOptions(all, names);
  return (
    <Select.Root label={label} value={value} onValueChange={onChange}>
      <Select.Trigger variant="plain" />
      {named.map((o) => (
        <Select.Item key={o.value} value={o.value}>
          {o.name}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

function useNamedOptions(options: readonly string[], names: OptionNames | undefined): Named[] {
  const t = useT();
  const locale = useLocale();
  if (!names) {
    return options.map((value) => ({ value, name: value }));
  }
  const nameOf =
    names === 'region'
      ? (code: string) => countryName(code, locale)
      : (tag: string) => langTagName(t, tag, locale);
  return sortedByName(
    options.map((value) => ({ value, name: nameOf(value) })),
    locale,
  );
}

function sortedByName(named: Named[], locale: string): Named[] {
  const coded = (entry: Named) => (entry.name === entry.value ? 0 : 1);
  return named.sort((a, b) => coded(a) - coded(b) || a.name.localeCompare(b.name, locale));
}
