import type { Answered, Rendered, Vars } from '../engine';
import type { Resolution, TranslateOptions } from './instance';

function varsOf(params: Record<string, unknown> | undefined): Vars | undefined {
  if (!params) {
    return undefined;
  }
  const vars: Vars = {};
  for (const [name, value] of Object.entries(params)) {
    vars[name] = typeof value === 'number' ? value : String(value);
  }
  return vars;
}

function answeredBy({ res, usedNS, usedLng }: Resolution, locale: string): Answered | undefined {
  return res === undefined ? undefined : { scope: usedNS ?? null, locale: usedLng ?? locale };
}

/** What i18next hands its post-processors about one message, with the locale
 *  the instance speaks when the call named none. */
export interface Translated {
  text: string;
  key: string;
  options: TranslateOptions;
  active: string;
}

/** One message as the tools read it, but for its holes. */
export function renderedFrom({ text, key, options, active }: Translated): Omit<Rendered, 'holes'> {
  const locale = options.lng ?? active;
  const resolved = options.i18nResolved ?? {};
  return {
    key: resolved.exactUsedKey ?? key,
    from: answeredBy(resolved, locale),
    locale,
    text,
    vars: varsOf(resolved.usedParams),
  };
}
