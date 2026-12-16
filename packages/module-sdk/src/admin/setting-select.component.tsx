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
 * stored setting the schema no longer names still shows. Option `i` reads as
 * `labels[i]`, in the server's order, when labels are given. Otherwise options
 * that are codes of `names` read as their names, sorted by name after the
 * options that are not codes. */
export function SettingSelect({
  label,
  value,
  options,
  labels,
  names,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  options: string[];
  labels?: readonly string[];
  names?: OptionNames;
  onChange: (v: string) => void;
}>) {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  const coded = useNamedOptions(all, names);
  const named = labels ? labelled(all, options, labels) : coded;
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

function labelled(
  all: readonly string[],
  options: readonly string[],
  labels: readonly string[],
): Named[] {
  return all.map((value) => ({ value, name: labels[options.indexOf(value)] ?? value }));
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
